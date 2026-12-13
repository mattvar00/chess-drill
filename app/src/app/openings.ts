/**
 * L'onglet Ouvertures, version « diagnostic d'abord » (maquette du prototype, 25 nov. 2026) :
 * - la liste : tes ouvertures par couleur et premier coup adverse, les plus jouées d'abord, un seul chiffre (ton score) ;
 * - la page d'une ouverture : ton score, où se jouent tes défaites, tes variantes, tes parties, puis de quoi travailler.
 * Un score n'est coloré que s'il s'écarte nettement de 50 % ; sous 15 parties, il reste gris (trop peu pour juger).
 */
import { registerFamilies, trunkDock, trunkRow, trunkTiles } from './trunk';
import { refBranch } from '../core/drill';
import { keyMoment, myWp } from '../core/stats';
import { PHASE_LABEL, type Phase } from '../core/phase';
import type { Bloc, Game, System } from '../core/types';
import { $, esc, icon, plural } from '../ui/dom';
import { BR, REP, store } from './store';
import { lossPhase } from './course';
import { arenaUrl } from './arena';
import { bindPath, courseBoard, courseDock, pathBlock, setCurrentCourse, shortName, unitFor } from './path';
import { gameUrl } from './games';

const MIN_N = 15;
const pts = (gs: Game[]) => gs.reduce((a, g) => a + (g.res === 'W' ? 1 : g.res === 'D' ? .5 : 0), 0);
const scoreOf = (gs: Game[]) => (gs.length ? Math.round(100 * pts(gs) / gs.length) : null);
/** Nettement au-dessus ou en dessous de 50 % : l'intervalle à 90 % ne contient pas 50 %. */
function verdict(p: number | null, n: number): 'good' | 'bad' | 'mid' | 'few' {
  if (p == null || n < MIN_N) return 'few';
  const half = 164.5 * Math.sqrt(.25 / n);
  return p - 50 > half ? 'good' : 50 - p > half ? 'bad' : 'mid';
}
const bar = (p: number | null, v: string) => `<span class="obar ${v}" aria-hidden="true"><i style="--w:${p ?? 0}%"></i></span>`;
const pct = (p: number | null, v: string) => `<span class="opct ${v}">${p == null ? '–' : p + ' %'}</span>`;

/** Les parties de chaque cours (une partie appartient au cours de la ligne qu'elle a suivie le plus longtemps). */
function gamesBySys(): Map<string, Game[]> {
  const m = new Map<string, Game[]>();
  for (const g of store.games) { const id = refBranch(g, BR); if (!id) continue; const s = BR[id].sys.id; (m.get(s) ?? m.set(s, []).get(s)!).push(g); }
  for (const l of m.values()) l.sort((a, b) => b.t - a.t);
  return m;
}
/** Tes parties dans une ouverture (tous ses cours) : leur nombre, ton score, et la couleur du score comme dans la liste. */
export function openingScore(ids: string[]): { n: number; p: number | null; v: 'few' | 'bad' | 'good' | 'mid' } {
  const byS = gamesBySys(), gs = ids.flatMap(id => byS.get(id) ?? []), n = gs.length, p = scoreOf(gs);
  return { n, p, v: p == null || n < MIN_N ? 'few' : p <= 45 ? 'bad' : p >= 55 ? 'good' : 'mid' };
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
const groupName = (b: Bloc) => `${b.side === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'}, ${b.titre.charAt(0).toLowerCase()}${b.titre.slice(1)}`;
export const openingUrl = (sysId: string) => `#/o/${sysId}`;

/* ---------- la liste ---------- */
const RANG = { g: 'Grande ligne', s: 'Variante sérieuse', c: 'Coup de côté' } as const;
const SIDE_KEY = 'cd_rep_side';
/**
 * La liste des ouvertures : un camp à la fois, et dans ce camp une hiérarchie lisible d'un coup d'œil.
 * - le nombre de parties et la longueur de la barre disent ce que tu rencontres le plus (c'est l'ordre de la liste) ;
 * - le rang dit ce que vaut l'ouverture dans la théorie (grande ligne, variante sérieuse, coup de côté) ;
 * - à droite, tes lignes apprises et le bouton qui lance la suivante ;
 * - le pourcentage est ton score ; « À travailler d'abord » réunit celles qui sont fréquentes et sous 45 %.
 * Les ouvertures vues moins d'une partie sur trente sont repliées à la fin.
 */
export function viewOpeningList(root: HTMLElement) {
  const by = gamesBySys();
  type Row = { b: Bloc; s: System; gs: Game[] };
  const rows: Row[] = [];
  for (const b of REP.blocs.filter(b => b.id !== 'plans')) { const fams = new Map<string, Row>();
    for (const s of b.systemes) { const gs = by.get(s.id) ?? []; if (!gs.length && s.statut === 'alternatif') continue;
      const f = fams.get(famName(s)); if (f) f.gs.push(...gs); else fams.set(famName(s), { b, s, gs: [...gs] }); }
    rows.push(...fams.values()); }
  const fam = (s: System) => (familyOf(s.id)?.list ?? [s]).map(x => x.id);
  let side: 'w' | 'b' = 'w'; try { if (localStorage.getItem(SIDE_KEY) === 'b') side = 'b'; } catch { /* pas de stockage */ }
  // à droite : tes lignes apprises, et le bouton qui lance la suivante
  const lines = (s: System, t: NonNullable<ReturnType<typeof trunkRow>>) => (t.next
    ? `<a class="rp-go" href="#/seance?a=${s.id}&r=%23%2Frep" aria-label="Apprendre la ligne suivante : ${esc(famName(s))} (${t.text} apprises)">${icon('play')}<small>${t.done} sur ${t.total}</small></a>`
    : `<span class="rp-go done" aria-label="${t.text} apprises">${icon('check')}<small>${t.done} sur ${t.total}</small></span>`);
  const draw = () => {
    const mine = rows.filter(r => r.b.side === side).sort((a, c) => c.gs.length - a.gs.length), total = mine.reduce((a, r) => a + r.gs.length, 0), max = mine[0]?.gs.length || 1;
    const few = Math.max(5, Math.ceil(total / 30)), main = mine.filter(r => r.gs.length >= few), rare = mine.filter(r => r.gs.length < few);
    // une ouverture de la liste : à gauche combien de fois tu la rencontres, puis son nom, son rang, tes lignes, et ton score au bout de la barre
    // la même règle que « À travailler d'abord », lisible sans légende : rouge à 45 % ou moins, vert à 55 % ou plus
    const row = (r: Row) => { const n = r.gs.length, p = scoreOf(r.gs), v = p == null || n < MIN_N ? 'few' : p <= 45 ? 'bad' : p >= 55 ? 'good' : 'mid', t = trunkRow(fam(r.s));
      return `<div class="rp-row"><a class="rp-link" href="#/o/${r.s.id}">
        <span class="rp-n"><b>${n}</b><small>${n > 1 ? 'parties' : 'partie'}</small></span>
        <span class="rp-body"><b>${esc(famName(r.s))}</b><small>${RANG[r.s.rang ?? 'c']}</small>
          <span class="rp-f"><span class="rp-bar" aria-hidden="true"><i style="--w:${Math.max(3, Math.round(100 * n / max))}%"></i></span><span class="rp-sc ${v}">${p == null ? '–' : `${p} %`}</span></span></span></a>${t ? lines(r.s, t) : ''}</div>`; };
    // fréquentes et sous 45 % : ce sont elles qui te coûtent des points
    const todo = main.filter(r => r.gs.length >= MIN_N && (scoreOf(r.gs) ?? 100) <= 45).sort((a, c) => c.gs.length * (50 - scoreOf(c.gs)!) - a.gs.length * (50 - scoreOf(a.gs)!)).slice(0, 3);
    const groups = REP.blocs.filter(b => b.side === side).map(b => ({ b, rs: main.filter(r => r.b === b) })).filter(g => g.rs.length).sort((a, c) => c.rs.reduce((x, r) => x + r.gs.length, 0) - a.rs.reduce((x, r) => x + r.gs.length, 0));
    const part = (n: number) => { const k = Math.round(10 * n / Math.max(1, total)); return k >= 1 ? `${k} ${k > 1 ? 'parties' : 'partie'} sur 10` : 'moins d\'une partie sur 10'; };
    $('#rpBody', root).innerHTML = `
      ${todo.length ? `<section class="rp-todo"><h2>À travailler d'abord</h2><p>Tu les rencontres souvent et tu y marques moins de 45 %.</p>
        <div class="rp-chips">${todo.map(r => `<a href="#/o/${r.s.id}"><b>${esc(famName(r.s))}</b><small>${plural(r.gs.length, 'partie')} · ${scoreOf(r.gs)} %</small></a>`).join('')}</div></section>` : ''}
      ${groups.map(g => { const all = g.rs.flatMap(r => r.gs);
        return `<section><h2 class="rp-h"><span>${esc(g.b.titre)}</span><small>${part(all.length)} · ${scoreOf(all)} %</small></h2><div class="surf rp-card">${g.rs.map(row).join('')}</div></section>`; }).join('')}
      ${rare.length ? `<details class="rp-rare"><summary><span>Plus rares</span><small>${plural(rare.length, 'ouverture')}, moins de ${few} parties chacune</small>${icon('chev', 'chev')}</summary>
        <div class="surf rp-card">${rare.map(r => { const n = r.gs.length, p = scoreOf(r.gs);
          return `<a class="rp-mini" href="#/o/${r.s.id}"><b>${esc(famName(r.s))}</b><small>${n ? `${plural(n, 'partie')} · ${p} %` : 'pas encore jouée'}</small>${icon('chev', 'chev')}</a>`; }).join('')}</div></details>` : ''}
      <p class="onote">Le nombre et la barre : tes parties depuis le ${since()}. Le pourcentage : ton score, en rouge à 45 % ou moins, en vert à 55 % ou plus, en gris sous ${MIN_N} parties. À droite : tes lignes apprises.</p>`;
    root.querySelectorAll<HTMLButtonElement>('#rpSide button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side)));
  };
  const since = () => { const t = store.games.reduce((a, g) => Math.min(a, g.t), Infinity); return Number.isFinite(t) ? new Date(t * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) : 'le début'; };
  root.innerHTML = `${trunkTiles()}<div class="rp"><div class="seg rp-side" id="rpSide" role="group" aria-label="Camp"><button type="button" data-side="w">Avec les Blancs</button><button type="button" data-side="b">Avec les Noirs</button></div><div id="rpBody"></div></div>${trunkDock()}`;
  $('#rpSide', root).addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-side]'); if (!b || b.dataset.side === side) return;
    side = b.dataset.side as 'w' | 'b'; try { localStorage.setItem(SIDE_KEY, side); } catch { /* pas de stockage */ } draw(); });
  draw();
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
  if (!fam) { location.replace('#/rep'); return; }
  const { b, list } = fam, sys = list.find(x => x.id === sysId) ?? list[0], byS = gamesBySys(), games = list.flatMap(x => byS.get(x.id) ?? []).sort((x, y) => y.t - x.t);
  const n = games.length, p = scoreOf(games), v = verdict(p, n), here = openingUrl(sys.id);
  setCurrentCourse(sys.id);
  // le score en partie ne se lit que dans « Mes parties » ; la page du cours commence par le chemin
  const head = `<p class="oline">${p == null ? '' : `<b class="${v}">${p} %</b>`}<span>${n ? `des points sur ${plural(n, 'partie')}` : 'Pas encore de partie'} · ${b.side === 'w' ? 'Blancs' : 'Noirs'}</span></p>`;
  const wrap = (html: string) => { root.innerHTML = `<div class="opage">${head}${html}</div>`; };

  if (tab === 'parties') {
    if (!n) { wrap('<p class="oempty">Pas encore de partie dans cette ouverture.</p>'); return; }
    const lost = games.filter(g => g.res === 'L'), ph: Record<Phase, Game[]> = { ouv: [], mil: [], fin: [] };
    for (const g of lost) { const k = lossPhase(g); if (k) ph[k].push(g); }
    const nPh = ph.ouv.length + ph.mil.length + ph.fin.length, PHS: Phase[] = ['ouv', 'mil', 'fin'];
    const phOf = new Map<string, Phase>(); for (const k of PHS) for (const g of ph[k]) phOf.set(g.id, k);
    const grow = (g: Game) => { const k = keyMoment(g);
      return `<a class="orow" href="${keyUrl(g, here + '?v=parties')}">${spark(g)}<span class="ot"><b>${esc(g.opp)}</b><small>${dateFr(g.t)}${k ? ` · ${Math.floor(k.ply / 2) + 1}${k.ply % 2 ? '…' : '.'}${esc(k.san)}, ${k.before} → ${k.after} %` : ''}</small></span><i class="ores ${g.res}"></i></a>`; };
    const ids = new Set(games.map(g => g.id)), faults = store.faults.filter(f => ids.has(f.game)).length;
    wrap(`<div class="op">${nPh ? `<h2 class="oh">Tes ${plural(nPh, 'défaite')}, par phase</h2>
      <div class="ophases" id="ophases">${PHS.filter(k => ph[k].length).map(k => `<button type="button" data-ph="${k}" class="${k}" style="flex-grow:${ph[k].length}" aria-label="${PHASE_LABEL[k]} : ${plural(ph[k].length, 'défaite')}">${ph[k].length}</button>`).join('')}</div>
      <div class="olegend">${PHS.map(k => `<span><i class="${k}"></i>${PHASE_LABEL[k].replace(' de partie', '')} ${ph[k].length}</span>`).join('')}</div>` : ''}
      <div class="odots" id="odots">${games.map(g => `<a href="${keyUrl(g, here + '?v=parties')}" class="${g.res}" data-ph="${phOf.get(g.id) ?? ''}" aria-label="${esc(g.opp)}, ${dateFr(g.t)}"></a>`).join('')}</div>
      <div class="olegend"><span><i class="W"></i>gagnée</span><span><i class="L"></i>perdue</span><span><i class="D"></i>nulle</span></div>
      <div id="glist" class="surf ocard">${games.slice(0, 5).map(grow).join('')}</div>
      ${faults ? `<a class="btn block ofaults" href="#/wood?o=${list.map(x => x.id).join(',')}&r=${encodeURIComponent(here + '?v=parties')}">Rejouer mes ${plural(faults, 'faute')} ici</a>` : ''}</div>`);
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
