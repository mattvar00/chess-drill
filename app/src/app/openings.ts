/**
 * L'onglet Ouvertures, bâti comme le débrief : on montre ce qui se passe dans tes parties, puis on joue.
 * - la liste : cinq positions où tes ouvertures dérapent, puis tes ouvertures (position habituelle, courbe moyenne, chances à la sortie) ;
 * - la page d'une ouverture : le film du dernier dérapage, cinq positions à jouer, les autres films, puis ses lignes, une partie, tes parties.
 */
import { drawIn } from '../ui/motion';
import { registerFamilies, slipPlan, trunkRow } from './trunk';
import { filOf } from '../core/trunk';
import { refBranch } from '../core/drill';
import { isEarly, meanCurve, usualFen, usualSlip } from '../core/early';
import type { Fault } from '../core/analysis';
import type { Moment } from '../core/debrief';
import { miniFen } from '../ui/board';
import { CURVE_INK, curveOf } from './debrief';
import { playInline, slipMoment } from './film';
import { loopUrl, pick, playCard } from './loop';
import { keyMoment, myWp } from '../core/stats';
import { PHASE_LABEL, type Phase } from '../core/phase';
import type { Bloc, Game, System } from '../core/types';
import { $, esc, icon, plural } from '../ui/dom';
import { BR, REP, store } from './store';
import { lossPhase } from './course';
import { arenaUrl } from './arena';
import { bindPath, courseBoard, courseDock, pathBlock, setCurrentCourse, shortName, unitFor } from './path';
import { gameUrl } from './games';
import { redirect } from './nav';
import { mountLiving, warmLiving } from './living';

/** Les parties de chaque cours (une partie appartient au cours de la ligne qu'elle a suivie le plus longtemps). */
function gamesBySys(): Map<string, Game[]> {
  const m = new Map<string, Game[]>();
  for (const g of store.games) { const id = refBranch(g, BR); if (!id) continue; const s = BR[id].sys.id; (m.get(s) ?? m.set(s, []).get(s)!).push(g); }
  for (const l of m.values()) l.sort((a, b) => b.t - a.t);
  return m;
}
/** Une ouverture = une famille de cours : « Sveshnikov : ligne principale » et « Sveshnikov : quand il prend en c6 » n'en font qu'une. */
/** Le nom de l'ouverture : la partie avant « : », sauf quand elle ne dit rien (« Les autres : Fermée, Grand Prix… »). */
export const famTitle = (t: string) => { const [a, ...r] = t.split(' : '); return shortName(r.length && /^les autres$/i.test(a.trim()) ? r.join(' : ') : a); };
const famName = (s: System) => famTitle(s.titre);
/** Les cours d'une même ouverture (« Sveshnikov : ligne principale », « … quand il prend en c6 »). */
export const familySystems = (sysId: string): System[] => familyOf(sysId)?.list ?? [];
const partName = (s: System) => { const t = s.titre.split(' : '); return t.length > 1 ? t.slice(1).join(' : ') : 'le cours'; };
function familyOf(sysId: string): { b: Bloc; list: System[] } | null {
  for (const b of REP.blocs) { const s = b.systemes.find(x => x.id === sysId); if (s) return { b, list: b.systemes.filter(x => famName(x) === famName(s) && (x.statut !== 'alternatif' || x.id === s.id)) }; }
  return null;
}
export const openingUrl = (sysId: string) => `#/o/${sysId}`;

/* ---------- ce que tes parties en disent ---------- */
let sysMemo: { games: Game[]; faults: Fault[]; by: Map<string, string> } | null = null;
/** Le cours de chaque partie rattachée à une ouverture, calculé une fois par jeu de données. */
function sysOf(): Map<string, string> {
  if (sysMemo?.games !== store.games || sysMemo.faults !== store.faults) { const by = new Map<string, string>(); for (const g of store.games) { const id = refBranch(g, BR); if (id) by.set(g.id, BR[id].sys.id); } sysMemo = { games: store.games, faults: store.faults, by }; }
  return sysMemo.by;
}
export const openingOfGame = (gameId: string): string | null => sysOf().get(gameId) ?? null;
export const familyNameOf = (sysId: string | null): string => { const f = sysId ? familyOf(sysId) : null; return f ? famName(f.list[0]) : ''; };
/** Tes fautes d'ouverture, dans une ouverture (tous ses cours) ou dans toutes, de la plus récente à la plus ancienne. */
export function slipsIn(sysId: string | null): Fault[] {
  const ids = sysId ? new Set(familySystems(sysId).map(x => x.id)) : null, by = sysOf();
  return store.faults.filter(f => isEarly(f) && (ids ? ids.has(by.get(f.game) ?? '') : by.has(f.game))).sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
}
/** Les films de ces fautes : une seule par partie, la première, celle qui fait sortir de la route. */
export function slipReel(sysId: string): { g: Game; m: Moment; f: Fault }[] {
  const games = new Map(store.games.map(g => [g.id, g])), first = new Map<string, Fault>(); for (const f of slipsIn(sysId)) { const x = first.get(f.game); if (!x || f.ply < x.ply) first.set(f.game, f); }
  return [...first.values()].flatMap(f => { const g = games.get(f.game); return g && myWp(g) ? [{ g, m: slipMoment(g, f), f }] : []; }).sort((a, b) => b.g.t - a.g.t);
}
/** Une moyenne bouge peu : on la lisse (le trait oscille d'un camp à l'autre) et on l'étire autour de 50 %, pour que sa forme se lise en petit. */
const wide = (w: number[]) => w.map((_, i) => { const l = w.slice(Math.max(0, i - 2), i + 3), v = l.reduce((a, b) => a + b, 0) / l.length; return Math.max(2, Math.min(98, 50 + (v - 50) * 3)); });

/* ---------- la liste ---------- */
const SIDE_KEY = 'cd_rep_side';
/**
 * L'onglet Ouvertures : d'abord jouer (cinq positions où tes ouvertures dérapent), puis tes ouvertures, les plus rencontrées d'abord.
 * Une ouverture se reconnaît à sa position habituelle et à la courbe moyenne de tes chances sur ses douze premiers coups.
 * Le score en victoires n'y est pas : sur vingt ou quarante parties, il change au hasard (voir core/early.ts).
 */
/** La position habituelle d'une ouverture, relue seulement quand une partie s'y ajoute. */
const USUAL = 'cd_usual', usual = new Map<string, string | null>((() => { try { return JSON.parse(localStorage.getItem(USUAL) ?? '[]') as [string, string | null][]; } catch { return []; } })());
export function viewOpeningList(root: HTMLElement) {
  const by = gamesBySys(); type Row = { b: Bloc; s: System; gs: Game[] }; const rows: Row[] = [];
  for (const b of REP.blocs.filter(b => b.id !== 'plans')) { const fams = new Map<string, Row>();
    for (const s of b.systemes) { const gs = by.get(s.id) ?? []; if (!gs.length && s.statut === 'alternatif') continue;
      const f = fams.get(famName(s)); if (f) f.gs.push(...gs); else fams.set(famName(s), { b, s, gs: [...gs] }); }
    rows.push(...fams.values()); }
  let side: 'w' | 'b' = 'w'; try { if (localStorage.getItem(SIDE_KEY) === 'b') side = 'b'; } catch { /* pas de stockage */ }
  const thumb = (r: Row) => { r.gs.sort((a, b) => b.t - a.t); const key = `${r.s.id}:${r.gs.length}:${r.gs[0]?.id}`, known = usual.has(key), f = known ? usual.get(key)! : usualFen(r.gs);
    if (!known) { for (const k of [...usual.keys()]) if (k.startsWith(r.s.id + ':')) usual.delete(k); usual.set(key, f); try { localStorage.setItem(USUAL, JSON.stringify([...usual])); } catch { /* relu la prochaine fois */ } } return (f ? miniFen(f, r.b.side) : courseBoard(unitFor(r.b, r.s))).replace(/class="mini( cthumb)?"/, 'class="mini cthumb"'); };
  const draw = () => {
    const mine = rows.filter(r => r.b.side === side).sort((a, c) => c.gs.length - a.gs.length), total = mine.reduce((a, r) => a + r.gs.length, 0), few = Math.max(5, Math.ceil(total / 30));
    const main = mine.filter(r => r.gs.length >= few), rare = mine.filter(r => r.gs.length < few);
    const row = (r: Row) => { const w = meanCurve(r.gs);
      return `<a class="op-row" href="#/o/${r.s.id}">${thumb(r)}<span class="op-t"><b>${esc(famName(r.s))}</b><small>${plural(r.gs.length, 'partie')}</small></span>${w ? `${curveOf(wide(w), w.length - 1, 'op-cv')}<b class="op-p">${Math.round(w[w.length - 1])}<small>%</small></b>` : ''}</a>`; };
    $('#rpBody', root).innerHTML = `<div class="surf rp-card">${main.map(row).join('')}</div>
      <p class="foot">Tes chances moyennes sur les douze premiers coups, et où tu en es à la sortie.</p>
      ${rare.length ? `<details class="rp-rare"><summary><span>Plus rares</span><small>${plural(rare.length, 'ouverture')}</small>${icon('chev', 'chev')}</summary>
        <div class="surf rp-card">${rare.map(r => `<a class="rp-mini" href="#/o/${r.s.id}"><b>${esc(famName(r.s))}</b><small>${r.gs.length ? plural(r.gs.length, 'partie') : 'pas encore jouée'}</small>${icon('chev', 'chev')}</a>`).join('')}</div></details>` : ''}`;
    root.querySelectorAll<HTMLButtonElement>('#rpSide button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
    drawIn(root, `ouv:${side}:${store.games.length}`, '.op-cv');
    warmLiving(root, main.map(r => ({ ids: familySystems(r.s.id).map(x => x.id), games: r.gs })));
  };
  root.innerHTML = `${CURVE_INK}${playCard({ axis: 'ouverture' }, '#/rep', 'Là où ça dérape', 'Cinq positions sorties de tes ouvertures. Trouve mieux que ce que tu as joué.')}<section class="rp"><h2 class="op-h">Tes ouvertures</h2><div class="seg rp-side" id="rpSide" role="group" aria-label="Camp"><button type="button" data-side="w">Avec les Blancs</button><button type="button" data-side="b">Avec les Noirs</button></div><div id="rpBody"></div></section>`;
  $('#rpSide', root).addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-side]'); if (!b || b.dataset.side === side) return;
    side = b.dataset.side as 'w' | 'b'; try { localStorage.setItem(SIDE_KEY, side); } catch { /* pas de stockage */ } draw(); });
  draw();
}
/**
 * La page d'une ouverture : l'échiquier est le menu. Il s'ouvre sur la position où l'ouverture se sépare, et montre ce que tes adversaires
 * y ont joué contre toi, le plus fréquent d'abord. On touche un coup : l'échiquier y va, et « Apprendre » suit.
 * Dessous, ce que tes parties en disent : les positions où ça dérape, tes parties, toutes les lignes.
 */
export function viewOpeningHome(root: HTMLElement, sysId: string): () => void {
  const fam = familyOf(sysId)!, id = fam.list[0].id, by = gamesBySys(), games = fam.list.flatMap(x => by.get(x.id) ?? []).sort((a, b) => b.t - a.t), w = meanCurve(games), set = pick({ sys: id }, 1), from = `#/o/${id}`, here = encodeURIComponent(from), t = trunkRow(fam.list.map(x => x.id)), fil = filOf(fam.list.map(x => x.id)), play = arenaUrl(id);
  const row = (href: string, ic: string, a: string, b: string) => `<a class="rowi" href="${href}"><span class="ico">${icon(ic)}</span><span class="body"><b>${a}</b><small>${b}</small></span>${icon('chev', 'chev')}</a>`;
  root.innerHTML = `<section class="living" id="living"></section>
    <section class="grp lv-more"><h2 class="op-h">Dans tes parties</h2><div class="surf card list">
      ${t ? row(`#/o/${id}?v=lignes`, 'book', fil ? `Le fil : ${fil.length} idées` : 'Toutes les lignes', `${t.done} ${fil ? 'lignes ' : ''}apprises sur ${t.total}`) : ''}
      ${set.length ? row(loopUrl({ sys: id }, from), 'target', 'Rejouer 5 positions', 'Où tu t\'es trompé dans cette ouverture') : ''}
      ${games.length ? row(`#/o/${id}?v=parties`, 'restart', `Tes ${games.length} parties`, w ? `${Math.round(w[w.length - 1])} % de chances de gagner après 12 coups` : '') : ''}
    </div></section>`;
  return mountLiving($('#living', root), { ids: fam.list.map(x => x.id), side: fam.b.side, games, play: `${play}${play.includes('?') ? '&' : '?'}r=${here}`, back: here, title: famTitle(fam.list[0].titre), other: s => { const f = familyOf(s); return f ? { name: famName(f.list[0]), url: openingUrl(f.list[0].id) } : null; } });
}

/* ---------- la page d'une ouverture ---------- */
function spark(g: Game, w = 84, h = 28): string {
  const v = myWp(g); if (!v || v.length < 3) return `<span class="ospark" style="width:${w}px"></span>`;
  const n = v.length - 1, P = (i: number) => `${(i * w / n).toFixed(1)},${(h - v[i] * h / 100).toFixed(1)}`;
  const k = keyMoment(g), dot = k ? `<circle cx="${(k.ply * w / n).toFixed(1)}" cy="${(h - v[k.ply] * h / 100).toFixed(1)}" r="3.2" class="okey"/>` : '';
  return `<svg class="ospark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" class="omid"/><polyline points="${v.map((_, i) => P(i)).join(' ')}"/>${dot}</svg>`;
}
/** La revue d'une partie, ouverte sur son moment clé (le coup qui t'a coûté le plus). */
const keyUrl = (g: Game, back: string) => { const k = keyMoment(g); return gameUrl(g.id, k ? k.ply + 1 : undefined, back); };
const dateFr = (t: number) => new Date(t * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

export type OTab = 'chemin' | 'parties';
/**
 * La page d'une ouverture, la seule, en deux vues.
 * - Chemin : le cours (une case par chapitre, nommée par le coup adverse), et en bas le socle « Continuer / Réviser / Jouer » ;
 * - Mes parties (bouton en haut à droite) : ton score, où se jouent tes défaites, et tes parties ouvertes sur leur moment clé ;
 * Une ouverture faite de plusieurs cours (Sveshnikov) les propose en haut du chemin.
 */
export function viewOpeningPage(root: HTMLElement, sysId: string, tab: OTab = 'chemin'): (() => void) | void {
  const fam = familyOf(sysId);
  if (!fam) { redirect('#/rep'); return; }
  const { b, list } = fam, sys = list.find(x => x.id === sysId) ?? list[0], byS = gamesBySys(), games = list.flatMap(x => byS.get(x.id) ?? []).sort((x, y) => y.t - x.t);
  const n = games.length, here = openingUrl(sys.id);
  setCurrentCourse(sys.id);
  // le score en partie ne se lit que dans « Mes parties » ; la page du cours commence par le chemin
  const head = `<p class="oline"><span>${n ? plural(n, 'partie') : 'Pas encore de partie'} avec les ${b.side === 'w' ? 'Blancs' : 'Noirs'}</span></p>`;
  const wrap = (html: string) => { root.innerHTML = `<div class="opage">${head}${html}</div>`; };

  if (tab === 'parties') {
    if (!n) { wrap('<p class="oempty">Pas encore de partie dans cette ouverture.</p>'); return; }
    const lost = games.filter(g => g.res === 'L'), ph: Record<Phase, Game[]> = { ouv: [], mil: [], fin: [] };
    for (const g of lost) { const k = lossPhase(g); if (k) ph[k].push(g); }
    const nPh = ph.ouv.length + ph.mil.length + ph.fin.length, PHS: Phase[] = ['ouv', 'mil', 'fin'];
    const phOf = new Map<string, Phase>(); for (const k of PHS) for (const g of ph[k]) phOf.set(g.id, k);
    const grow = (g: Game) => { const k = keyMoment(g);
      return `<a class="orow" href="${keyUrl(g, here + '?v=parties')}">${spark(g)}<span class="ot"><b>${esc(g.opp)}</b><small>${dateFr(g.t)}${k ? ` · ${Math.floor(k.ply / 2) + 1}${k.ply % 2 ? '…' : '.'}${esc(k.san)}, ${k.before} → ${k.after} %` : ''}</small></span><i class="ores ${g.res}"></i></a>`; };
    wrap(`<div class="op">${nPh ? `<h2 class="oh">Tes ${plural(nPh, 'défaite')}, par phase</h2>
      <div class="ophases" id="ophases">${PHS.filter(k => ph[k].length).map(k => `<button type="button" data-ph="${k}" class="${k}" style="flex-grow:${ph[k].length}" aria-label="${PHASE_LABEL[k]} : ${plural(ph[k].length, 'défaite')}">${ph[k].length}</button>`).join('')}</div>
      <div class="olegend">${PHS.map(k => `<span><i class="${k}"></i>${PHASE_LABEL[k].replace(' de partie', '')} ${ph[k].length}</span>`).join('')}</div>` : ''}
      <div class="odots" id="odots">${games.map(g => `<a href="${keyUrl(g, here + '?v=parties')}" class="${g.res}" data-ph="${phOf.get(g.id) ?? ''}" aria-label="${esc(g.opp)}, ${dateFr(g.t)}"></a>`).join('')}</div>
      <div class="olegend"><span><i class="W"></i>gagnée</span><span><i class="L"></i>perdue</span><span><i class="D"></i>nulle</span></div>
      <div id="glist" class="surf ocard">${games.slice(0, 5).map(grow).join('')}</div></div>`);
    const P = root.querySelector<HTMLElement>('#ophases'), D = $('#odots', root), L = $('#glist', root);
    P?.addEventListener('click', e => { const bt = (e.target as HTMLElement).closest<HTMLElement>('[data-ph]'); if (!bt) return;
      const on = bt.classList.contains('on'); P.querySelectorAll('button').forEach(x => x.classList.remove('on')); P.classList.toggle('pick', !on); D.classList.toggle('pick', !on);
      if (on) { D.querySelectorAll('a').forEach(a => a.classList.remove('off')); L.innerHTML = games.slice(0, 5).map(grow).join(''); return; }
      bt.classList.add('on'); const k = bt.dataset.ph as Phase;
      D.querySelectorAll<HTMLElement>('a').forEach(a => a.classList.toggle('off', a.dataset.ph !== k));
      L.innerHTML = ph[k].slice(0, 6).map(grow).join(''); });
    return;
  }
  // le chemin : quand l'ouverture a plusieurs cours, on choisit lequel juste au-dessus
  const u = unitFor(b, sys);
  const pills = list.length > 1 ? `<nav class="opills" aria-label="Les cours de cette ouverture">${list.map(x => `<a href="${openingUrl(x.id)}" class="${x.id === sys.id ? 'on' : ''}" ${x.id === sys.id ? 'aria-current="page"' : ''}>${esc(partName(x).charAt(0).toUpperCase() + partName(x).slice(1))}</a>`).join('')}</nav>` : '';
  root.innerHTML = `<div class="opage">${pills}${pathBlock(u)}${courseDock(u, arenaUrl(sys.id))}</div>`;
  const hr = document.getElementById('hright'); if (hr) hr.innerHTML = `<a class="hlink" href="${here}?v=parties">Mes parties${n ? ` <span class="cn">${n}</span>` : ''}</a>`;
  bindPath(root, u);
}

/** Toutes les ouvertures (familles de cours), pour que la séance du jour en choisisse une. */
registerFamilies(() => { const seen = new Set<string>(), out: { name: string; ids: string[] }[] = [];
  for (const b of REP.blocs) for (const s of b.systemes) { const l = familyOf(s.id)?.list ?? [s]; if (seen.has(l[0].id)) continue; seen.add(l[0].id); out.push({ name: famName(l[0]), ids: l.map(x => x.id) }); }
  return out; });
