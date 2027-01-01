/**
 * L'onglet Ouvertures, bâti comme le débrief : on montre ce qui se passe dans tes parties, puis on joue.
 * - la liste : cinq positions où tes ouvertures dérapent, puis tes ouvertures (position habituelle, courbe moyenne, chances à la sortie) ;
 * - la page d'une ouverture : le film du dernier dérapage, cinq positions à jouer, les autres films, puis ses lignes, une partie, tes parties.
 */
import { figs } from '../ui/notation';
import { mainLines, registerFamilies, slipLine } from './trunk';
import { filOf } from '../core/trunk';
import { refBranch } from '../core/drill';
import { isEarly, usualFen } from '../core/early';
import type { Fault } from '../core/analysis';
import { miniFen } from '../ui/board';
import { loopUrl, pick } from './loop';
import { keyMoment, myWp } from '../core/stats';
import type { Bloc, Game, System } from '../core/types';
import { $, esc, icon, plural } from '../ui/dom';
import { BR, REP, played, store } from './store';
import { countsOf, etapesOf, type Etape } from '../core/etape';
import { arenaUrl } from './arena';
import { bindPath, courseBoard, courseDock, pathBlock, setCurrentCourse, shortName, unitFor } from './path';
import { gameUrl } from './games';
import { redirect } from './nav';
import { mountLiving, warmLiving } from './living';
import { lessonOf, lessonUrl, sinceText, yieldOf } from './lecons';
import { resultBlock } from './results';
import { resultOf, spreadOf } from '../core/result';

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
const DIT: Record<Etape, [string, string]> = { debut: ['debut', 'Début à revoir'], suite: ['suite', 'Suite à revoir'] };
let etMemo: { games: Game[]; m: Map<string, Etape> } | null = null;
/** Où une ouverture me coûte, par son premier cours. Calculé une fois par jeu de parties. */
export function etape(sysId: string): Etape | null { if (etMemo?.games !== store.games) { const F = new Map<string, Game[]>(); for (const [id, l] of gamesBySys()) { const k = familySystems(id)[0]?.id ?? id; F.set(k, [...(F.get(k) ?? []), ...l]); } etMemo = { games: store.games, m: etapesOf(F, played().values()) }; } return etMemo.m.get(familySystems(sysId)[0]?.id ?? sysId) ?? null; }
/** « Début à revoir », quand mes parties le prouvent. */
export const etapeTag = (id: string) => { const e = etape(id); return e ? `<small class="etp">${icon(DIT[e][0])}${DIT[e][1]}</small>` : ''; };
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

/* ---------- la liste ---------- */
const SIDE_KEY = 'cd_rep_side';
/**
 * L'onglet Ouvertures : d'abord jouer (cinq positions où tes ouvertures dérapent), puis tes ouvertures, les plus rencontrées d'abord.
 * Une ouverture se reconnaît à sa position habituelle, et à la bande de ses coups : verte là où tu sais quoi répondre.
 * Le score en victoires n'y est pas : sur vingt ou quarante parties, il change au hasard (voir core/early.ts).
 */
/** La position habituelle d'une ouverture, relue seulement quand une partie s'y ajoute. */
const USUAL = 'cd_usual', usual = new Map<string, string | null>((() => { try { return JSON.parse(localStorage.getItem(USUAL) ?? '[]') as [string, string | null][]; } catch { return []; } })());
/** L'échiquier d'une ouverture : sa position habituelle, ou `dflt` si mes parties n'en ont pas encore. */
export function openingThumb(id: string, gs: Game[], side: 'w' | 'b', dflt: () => string = () => ''): string {
  gs.sort((a, b) => b.t - a.t); const key = `${id}:${gs.length}:${gs[0]?.id}`, known = usual.has(key), f = known ? usual.get(key)! : usualFen(gs);
  if (!known) { for (const k of [...usual.keys()]) if (k.startsWith(id + ':')) usual.delete(k); usual.set(key, f); try { localStorage.setItem(USUAL, JSON.stringify([...usual])); } catch { /* relu la prochaine fois */ } }
  return (f ? miniFen(f, side) : dflt()).replace(/class="mini( cthumb)?"/, 'class="mini cthumb"');
}
const tally = (gs: Game[]) => [gs.length, gs.filter(g => g.res === 'W').length, gs.filter(g => g.res === 'D').length, gs.filter(g => g.res === 'L').length];
/** Gagnées, nulles, perdues, en une barre. */
const wdl = (r: number[]) => { const seg = (n: number, c: string) => (n ? `<i class="${c}" style="flex:${n}">${n / r[0] >= .13 ? n : ''}</i>` : ''); return r[0] ? `<span class="wlb" role="img" aria-label="${r[0]} parties : ${r[1]} gagnées, ${r[2]} nulles, ${r[3]} perdues">${seg(r[1], 'w')}${seg(r[2], 'd')}${seg(r[3], 'l')}</span>` : ''; };
export function viewOpeningList(root: HTMLElement) {
  const by = gamesBySys(); type Row = { b: Bloc; s: System; gs: Game[] }; const rows: Row[] = [];
  for (const b of REP.blocs.filter(b => b.id !== 'plans')) { const fams = new Map<string, Row>();
    for (const s of b.systemes) { const gs = by.get(s.id) ?? []; if (!gs.length && s.statut === 'alternatif') continue;
      const f = fams.get(famName(s)); if (f) f.gs.push(...gs); else fams.set(famName(s), { b, s, gs: [...gs] }); }
    rows.push(...fams.values()); }
  let side: 'w' | 'b' = 'w'; try { if (localStorage.getItem(SIDE_KEY) === 'b') side = 'b'; } catch { /* pas de stockage */ }
  const thumb = (r: Row) => openingThumb(r.s.id, r.gs, r.b.side, () => courseBoard(unitFor(r.b, r.s)));
  // toucher « Elo » : celles qui m'en coûtent le plus d'abord
  let worst = false; const elo = (r: Row) => yieldOf(familySystems(r.s.id).map(x => x.id), side)?.[4] ?? 0;
  const draw = () => {
    const mine = rows.filter(r => r.b.side === side).sort((a, c) => (worst ? elo(a) - elo(c) : 0) || c.gs.length - a.gs.length), total = mine.reduce((a, r) => a + r.gs.length, 0), few = Math.max(5, Math.ceil(total / 30));
    const main = mine.filter(r => r.gs.length >= few), rare = mine.filter(r => r.gs.length < few);
    const row = (r: Row) => { const y = yieldOf(familySystems(r.s.id).map(x => x.id), side), M = mainLines(familySystems(r.s.id).map(x => x.id));
      return `<a class="op-row" href="#/o/${r.s.id}">${thumb(r)}<span class="op-t"><b>${esc(famName(r.s))}</b>${etapeTag(r.s.id) || `<small>${M.length ? `${plural(M.filter(m => m.ok).length, 'ligne apprise', 'lignes apprises')} sur ${M.length}` : plural(r.gs.length, 'partie')}</small>`}${wdl(y ?? tally(r.gs))}</span>${y ? `<span class="op-e ${y[4] > 15 ? 'up' : y[4] < -15 ? 'dn' : ''}">${y[4] > 0 ? '+' : y[4] < 0 ? '−' : ''}${Math.abs(y[4])}</span>` : ''}</a>`; };
    $('#rpBody', root).innerHTML = `<div class="op-k"><span>${sinceText()}</span><span><i class="w"></i>gagnées</span><span><i class="l"></i>perdues</span><button type="button" data-sort aria-pressed="${worst}">Elo${icon('chev')}</button></div><div class="surf rp-card">${main.map(row).join('')}</div>
      ${rare.length ? `<details class="rp-rare"><summary><span>Plus rares</span><small>${plural(rare.length, 'ouverture')}</small>${icon('chev', 'chev')}</summary>
        <div class="surf rp-card">${rare.map(r => `<a class="rp-mini" href="#/o/${r.s.id}"><b>${esc(famName(r.s))}</b><small>${r.gs.length ? plural(r.gs.length, 'partie') : 'pas encore jouée'}</small>${icon('chev', 'chev')}</a>`).join('')}</div></details>` : ''}`;
    root.querySelectorAll<HTMLButtonElement>('#rpSide button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
    warmLiving(root, main.map(r => ({ ids: familySystems(r.s.id).map(x => x.id), games: r.gs })));
  };
  root.innerHTML = `<section class="rp"><div class="seg rp-side" id="rpSide" role="group" aria-label="Camp"><button type="button" data-side="w">Avec les Blancs</button><button type="button" data-side="b">Avec les Noirs</button></div><div id="rpBody"></div></section>`;
  $('#rpBody', root).addEventListener('click', e => { if ((e.target as HTMLElement).closest('[data-sort]')) { worst = !worst; draw(); } });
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
  const fam = familyOf(sysId)!, id = fam.list[0].id, by = gamesBySys(), games = fam.list.flatMap(x => by.get(x.id) ?? []).sort((a, b) => b.t - a.t), res = resultOf(games.filter(g => g.tc === 'rapid'), spreadOf(store.games)), set = pick({ sys: id }, 1), from = `#/o/${id}`, here = encodeURIComponent(from), M = mainLines(fam.list.map(x => x.id)), fil = filOf(fam.list.map(x => x.id)), play = arenaUrl(id);
  const row = (href: string, ic: string, a: string, b: string) => `<a class="rowi" href="${href}"><span class="ico">${icon(ic)}</span><span class="body"><b>${a}</b><small>${b}</small></span>${icon('chev', 'chev')}</a>`;
  // où j'en suis, en trois comptes tirés de mes parties ; un compte trop petit ne s'affiche pas
  const et = etape(id), C = countsOf(games, played().values()), cell = (ic: string, v: [number, number] | null, what: string, bad = false) => (v ? `<span class="${bad ? 'bad' : ''}"><b>${icon(ic)}${v[0]}<i> sur ${v[1]}</i></b><small>${what}</small></span>` : '');
  const info = cell('book', M.length ? [M.filter(m => m.ok).length, M.length] : null, M.length > 1 ? 'lignes principales apprises' : 'ligne principale apprise') + cell('debut', C.debut, 'Début : bons coups', et === 'debut') + cell('suite', C.suite, 'Suite : parties tenues', et === 'suite');
  const lsn = fam.list.map(x => lessonOf(x.id)).find(x => x);
  root.innerHTML = `<section class="living" id="living"></section>
    <section class="grp lv-more"><h2 class="op-h">Dans tes parties</h2><div class="surf card list">
      ${M.length ? row(`#/o/${id}?v=lignes`, 'book', fil && fil.length > 1 ? `Les ${fil.length} idées à connaître` : 'Toutes les lignes', plural(M.length, 'ligne principale', 'lignes principales')) : ''}
      ${lsn ? row(lessonUrl(lsn.key, from), 'bulb', 'Ce qui te coûte ici', `${plural(lsn.n, 'idée', 'idées')} à comprendre, sur tes parties`) : ''}
      ${set.length ? row(loopUrl({ sys: id }, from), 'target', 'Rejouer 5 positions', 'Où tu t\'es trompé dans cette ouverture') : ''}
      ${games.length ? row(`#/o/${id}?v=parties`, 'restart', `Tes ${games.length} parties`, res ? `${Math.round(res.out)} % de chances après 12 coups` : '') : ''}
    </div></section>`;
  return mountLiving($('#living', root), { info, fix: etape(id) === 'debut' ? slipLine(fam.list.map(x => x.id)) : null, ids: fam.list.map(x => x.id), side: fam.b.side, games, play: `${play}${play.includes('?') ? '&' : '?'}r=${here}`, back: here, title: famTitle(fam.list[0].titre), other: s => { const f = familyOf(s); return f ? { name: famName(f.list[0]), url: openingUrl(f.list[0].id) } : null; } });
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
    const grow = (g: Game) => { const k = keyMoment(g);
      return `<a class="orow" href="${keyUrl(g, here + '?v=parties')}">${spark(g)}<span class="ot"><b>${esc(g.opp)}</b>${figs(`<small>${dateFr(g.t)}${k ? ` · ${Math.floor(k.ply / 2) + 1}${k.ply % 2 ? '…' : '.'}${esc(k.san)}, ${k.before} → ${k.after} %` : ''}</small>`)}</span><i class="ores ${g.res}"></i></a>`; };
    wrap(`<div class="op">${resultBlock(games, store.games, list.map(x => x.id))}
      <div class="odots">${games.map(g => `<a href="${keyUrl(g, here + '?v=parties')}" class="${g.res}" aria-label="${esc(g.opp)}, ${dateFr(g.t)}"></a>`).join('')}</div>
      <div class="olegend"><span><i class="W"></i>gagnée</span><span><i class="L"></i>perdue</span><span><i class="D"></i>nulle</span></div>
      <div id="glist" class="surf ocard">${games.slice(0, 5).map(grow).join('')}</div></div>`);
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
