/** Onglet Parties (statistiques, liste) et revue d'une partie. */
import { Chess, tryMove, uciToObj } from '../core/chess';
import { buildFault, type Fault } from '../core/analysis';
import { CLASS, NOTABLE, commentMove, ecoName, evalText, reviewGame, type ReviewClass } from '../core/review';
import { myWp, AXES, byColor, byDay, byMoment, coldStart, phaseAccuracy, playerCard, profile, structureStats, type AxisKey, type Profile } from '../core/stats';
import { STRUCT } from '../core/structures';
import type { Game } from '../core/types';
import { Board } from '../ui/board';
import { quietReply } from '../core/calm';
import { meanCurve } from '../core/early';
import { advantageChart, bindChart, eloChart, setAdvantageCursor } from '../ui/charts';
import { $, esc, icon, plural } from '../ui/dom';
import { BR, store } from './store';
import { fullGame } from './api';
import { refreshGames } from './quick';
import { devOk, refBranch, inOpening } from '../core/drill';
import { insightsHtml, thrown } from './insights';
import { winLost } from './convert';
import { skillGames, skillProfile, type SkillRow } from '../core/skill';
import { themeLabel } from '../core/wood';
import { punishRate } from './exits';
import { shortName } from './path';
import { explorerSlot } from './explorer';
import { tight } from '../ui/coach';
import { arenaUrl, troubleIn } from './arena';
import { endRecord } from './endgame';

const chev = icon('chev', 'chev');
const RES: Record<string, string> = { W: 'Victoire', D: 'Nulle', L: 'Défaite' };
const TC: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapide', daily: 'Par jour' };
const day = (t: number, long = false) => new Date(t * 1000).toLocaleDateString('fr-FR', long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' });
const num = (i: number) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}`;
export const gameUrl = (id: string, ply?: number, back?: string) => `#/partie/${encodeURIComponent(id)}${ply != null || back ? '?' + new URLSearchParams({ ...(ply != null ? { i: String(ply) } : {}), ...(back ? { r: back } : {}) }) : ''}`;
function punishTile() {
  const R = punishRate(); if (!R.now.e && !R.before.e) return '';
  const pc = (x: { e: number; p: number }) => (x.e ? Math.round((100 * x.p) / x.e) : null), a = pc(R.now), b = pc(R.before);
  return `<a class="surf card tile t2 wide lnk" href="#/rep/sorties"><span class="tl">Erreurs adverses punies dans l'ouverture</span><b class="tn">${a == null ? '–' : a + ' %'}</b>
    <small>${R.now.e ? `${R.now.p} sur ${R.now.e}, ` : ''}4 dernières semaines${b != null ? ` (avant : ${b} %)` : ''}. Voir les punitions</small></a>`;
}

/* ---------- onglet Parties ---------- */
let period = 90, cadence = 'all', shown = 30;
/** Les trois vues de Progrès : le bilan (carte, constats, chiffres), la liste des parties, le bilan par ouverture. */
export type PTab = 'bilan' | 'parties' | 'chiffres';
let ptab: PTab = 'bilan';
const PERIODS = [[7, '7 jours'], [30, '30 jours'], [90, '90 jours']] as const;
const bar = (v: number | null, max = 100) => `<span class="prog"><b style="width:${v == null ? 0 : Math.max(0, Math.min(100, Math.round((100 * v) / max)))}%"></b></span>`;
const axis = (title: string, big: string, label: string, v: number | null, sub: string, max = 100) =>
  `<div class="axis"><div class="axh"><b>${title}</b><span class="big">${big}</span></div><small>${label}</small>${bar(v, max)}${sub ? `<p class="axs">${sub}</p>` : ''}</div>`;

/** Parties de la période et de la cadence choisies, les plus récentes d'abord. */
const inScope = () => { const cut = period ? Date.now() / 1000 - period * 86400 : 0; return store.games.filter(g => g.t >= cut && !store.state.ignored[g.id] && (cadence === 'all' || g.tc === cadence)).sort((a, b) => b.t - a.t); };
export function gameRow(g: Game, back?: string) {
  return `<a class="rowi" href="${gameUrl(g.id, undefined, back)}"><span class="chip ${g.color}" role="img" aria-label="${g.color === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'}"></span>
    <span class="body"><b>${esc(g.opp)} <span class="dim">${g.oppElo || ''}</span></b><small>${[opName(g), day(g.t), TC[g.tc] ?? g.tc].filter(Boolean).map(esc).join(', ')}</small></span>
    ${g.st?.acc != null ? `<span class="acc a-${g.res}" title="Ta précision">${g.st.acc}</span>` : ''}<span class="res res-${g.res}">${RES[g.res]}</span>${chev}</a>`;
}
/** Profil de la période et de la cadence choisies, avec les fautes les plus fréquentes. */
function scopeProfile(list: Game[]) {
  const byGame = new Map<string, Fault[]>(); for (const f of store.faults) (byGame.get(f.game) ?? byGame.set(f.game, []).get(f.game)!).push(f);
  return profile(list, ids => { const c: Record<string, number> = {}; for (const id of ids) for (const f of byGame.get(id) ?? []) c[f.theme] = (c[f.theme] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3); });
}
/** Le chiffre qui explique chaque note de la carte. */
function axisFacts(pr: Profile): Record<AxisKey, string> {
  const o = pr.opening, t = pr.tactics, c = pr.clock, ti = pr.tilt, fr = (n: number) => String(n).replace('.', ',');
  return {
    ouverture: o.coverage == null ? '' : `${o.coverage} % de tes parties restent dans ton répertoire`,
    milieu: pr.phases?.m != null ? `${pr.phases.m} % de précision en milieu de partie` : '',
    finale: pr.phases?.f != null ? `${pr.phases.f} % de précision en finale, sur ${plural(pr.phases.nF, 'partie')}` : '',
    tactique: t ? `${t.acc} % de précision, ${fr(t.blunders)} gaffe${t.blunders >= 2 ? 's' : ''} par partie` : '',
    conversion: pr.conversion?.rate != null ? `${pr.conversion.rate} % de positions gagnantes converties` : '',
    resilience: pr.resilience?.rate != null ? `${pr.resilience.rate} % de positions perdantes sauvées` : '',
    horloge: c.fastShare != null ? `${c.fastShare} % de tes coups joués en moins de 3 secondes` : '',
    rythme: ti ? `${fr(ti.perDay)} parties par jour joué, jusqu'à ${ti.maxDay} en une journée` : '',
  };
}
const axisName = (k: AxisKey) => AXES.find(a => a[0] === k)![1];
const article = (k: AxisKey) => (k === 'ouverture' || k === 'horloge' ? "l'" : k === 'rythme' || k === 'milieu' ? 'le ' : 'la ') + axisName(k).toLowerCase();

/* ---------- face à tes adversaires (core/skill.ts) ---------- */
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const frn = (n: number) => String(n).replace('.', ',');
/** Une ligne du comparatif : l'écart, sa barre autour de zéro (pleine couleur seulement si l'écart est fiable), et les gaffes des deux camps. */
function skillRow(r: SkillRow): string {
  const w = Math.min(50, Math.round(Math.abs(r.gap) / 6)), dir = r.gap >= 0 ? 'up' : 'down';
  return `<div class="axis skr"><div class="axh"><b>${esc(r.label)}</b><span class="big">${signed(r.gap)}</span></div>
    <span class="dvg ${r.sure ? dir : 'flat'}" role="img" aria-label="Écart de ${signed(r.gap)} points${r.sure ? ', fiable' : ', dans la marge du hasard'}"><b style="${r.gap >= 0 ? 'left' : 'right'}:50%;width:${w}%"></b></span>
    <small>${r.sure ? '<b class="sure">Fiable</b>' : 'Dans la marge du hasard'} · gaffes ${frn(r.bigMe)} % (eux ${frn(r.bigOp)} %) · ${r.n.toLocaleString('fr-FR')} coups</small></div>`;
}
let skillMemo: { key: string; rows: SkillRow[] } | null = null;
/**
 * « Face à tes adversaires » : tes coups comparés aux leurs, dans les mêmes situations. Ils ont ton classement : un écart négatif montre
 * où tu rends des points. Calculé à partir de la passe Maia de la nuit ; sans elle, on le dit.
 */
function skillBlock(list: Game[]): string {
  const n = skillGames(list); if (!list.some(g => g.st)) return '';
  if (n < 20) return `<section class="grp"><h2>Face à tes adversaires</h2><p class="pnote">Ce comparatif se calcule la nuit, après l'analyse de tes parties${n ? ` (${plural(n, 'partie prête', 'parties prêtes')} sur les 20 qu'il faut)` : ''}. Il apparaîtra ici dès qu'il est prêt.</p></section>`;
  const key = `${list.length}:${n}:${list[0]?.id}:${list[list.length - 1]?.id}`; if (skillMemo?.key !== key) skillMemo = { key, rows: skillProfile(list, BR) };
  const rows = skillMemo.rows, by = (g: SkillRow['group']) => rows.filter(r => r.group === g);
  // à travailler d'abord : les écarts négatifs fiables, du mieux établi au moins établi
  // (classés sur la borne prudente de la fourchette, pour qu'une petite série de parties ne passe pas devant un écart mieux établi)
  const weak = rows.filter(r => r.sure && r.gap < 0).sort((a, b) => a.hi - b.hi).slice(0, 2);
  const part = (title: string, l: SkillRow[], note = '') => l.length ? `<h3 class="skt">${title}</h3>${note ? `<p class="pnote">${note}</p>` : ''}<div class="surf card list axes">${l.map(skillRow).join('')}</div>` : '';
  return `<section class="grp skill"><h2>Face à tes adversaires</h2>
    <p class="pnote">Maia compare tes coups à ceux de tes adversaires, qui ont ton classement, dans les mêmes situations. Au-dessus de zéro, tu joues là comme un joueur mieux classé qu'eux. « Fiable » : l'écart ne vient pas du hasard. Les gaffes sont les coups qui coûtent au moins 10 points de chances. Sur ${plural(n, 'partie')}.</p>
    ${weak.length ? `<p class="skw"><b>À travailler d'abord :</b> ${weak.map(r => esc((r.group === 'ouverture' ? "après l'ouverture, " : '') + r.label.charAt(0).toLowerCase() + r.label.slice(1))).join(' ; puis ')}.</p>` : ''}
    ${part('Par phase', by('phase'), rows.some(r => r.id === 'ph:cours') ? "L'écart sur les coups de tes cours est très grand par nature : ce sont les coups appris." : '')}
    ${part("Après l'ouverture, selon ce que tu joues", by('ouverture').sort((a, b) => a.gap - b.gap))}
    ${part('Selon la position', by('situation'))}
  </section>`;
}

/** L'en-tête de Progrès : le titre, et le bouton qui va chercher tout de suite tes dernières parties sur Chess.com. */
const progHead = () => `<header class="pagehead proghead"><h1>Progrès</h1><button type="button" class="btn pri upd" id="bPull">${icon('refresh')}<span>Mettre à jour</span></button></header><p class="pullst" id="pullSt" role="status" hidden></p>`;
function bindPull(root: HTMLElement) {
  const b = root.querySelector<HTMLButtonElement>('#bPull'); if (!b) return;
  b.onclick = async () => { const st = $('#pullSt', root); b.disabled = true; b.classList.add('busy'); st.hidden = false; st.textContent = 'Je regarde sur Chess.com…';
    const n = await refreshGames(true); b.disabled = false; b.classList.remove('busy');
    if (n < 0) { st.textContent = 'Chess.com ne répond pas. Réessaie dans un instant.'; return; }
    if (n > 0) { viewGames(root); const s2 = $('#pullSt', root); s2.hidden = false; s2.textContent = `${plural(n, 'nouvelle partie', 'nouvelles parties')}. Le moteur les analyse maintenant.`; }
    else st.textContent = 'Tu es à jour : aucune nouvelle partie.'; };
}
/**
 * Progrès : ton Elo, puis les trois choses que l'app te fait travailler, chacune mesurée dans tes parties et ouverte sur son exercice.
 * On compare tes 100 dernières rapides à celles d'avant : sur 25 ou 50 parties, ces chiffres bougent du simple au triple par hasard.
 */
const LAST_N = 100;
function progressHtml(): string {
  const G = store.games.filter(g => !store.state.ignored[g.id] && g.tc === 'rapid' && g.wp?.length).sort((a, b) => a.t - b.t), all = store.games.filter(g => g.tc === 'rapid' && g.myElo).sort((a, b) => a.t - b.t);
  const pts = all.map(g => ({ t: g.t, e: g.myElo! })), d = pts.length ? pts[pts.length - 1].e - pts[0].e : 0;
  const elo = pts.length >= 3 ? `<section class="surf card padded tile"><div class="elohead"><div><span class="tl">Elo en rapide</span><b>${pts[pts.length - 1].e}</b></div><span class="res ${d >= 0 ? 'res-W' : 'res-L'}">${d >= 0 ? '+' : '−'}${Math.abs(d)}</span></div>${eloChart(pts)}</section>` : '';
  const quiet = new Map<string, number>(); for (const f of store.faults) if (quietReply(f)) quiet.set(f.game, (quiet.get(f.game) ?? 0) + 1);
  const won75 = (g: Game) => (myWp(g) ?? []).some(w => w >= 75), avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);
  // chaque mesure : ses parties, sa valeur sur un groupe, et le sens du progrès
  const M: { t: string; s: string; href: string; up: boolean; of: (l: Game[]) => number | null; fmt: (v: number) => string }[] = [
    { t: 'Ses coups calmes', s: 'Gaffes punies par une menace, sur 10 parties', href: '#/calme?r=%23%2Fprogres', up: false, of: l => l.length ? 10 * avg(l.map(g => quiet.get(g.id) ?? 0)) : null, fmt: v => v.toFixed(1).replace('.', ',') },
    { t: 'La sortie d\'ouverture', s: 'Tes chances après 12 coups', href: '#/atoi?r=%23%2Fprogres', up: true, of: l => { const w = meanCurve(l); return w ? w[w.length - 1] : null; }, fmt: v => `${Math.round(v)} %` },
    { t: 'Les positions gagnantes', s: 'Gagnées à partir de 75 % de chances', href: (() => { const g = thrown(G).filter(x => winLost(x) != null).pop(); return g ? `#/conclure?g=${encodeURIComponent(g.id)}&r=%23%2Fprogres` : '#/finales'; })(), up: true, of: l => { const x = l.filter(won75); return x.length >= 5 ? 100 * x.filter(g => g.res === 'W').length / x.length : null; }, fmt: v => `${Math.round(v)} %` }];
  const now = G.slice(-LAST_N), old = G.slice(0, -LAST_N), nb = Math.min(8, Math.floor(G.length / LAST_N)), blocks = Array.from({ length: nb }, (_, i) => G.slice(G.length - (nb - i) * LAST_N, G.length - (nb - i - 1) * LAST_N));
  const row = (m: typeof M[number]) => { const a = m.of(now), b = old.length >= LAST_N ? m.of(old) : null; if (a == null) return ''; const V = blocks.map(m.of).map(v => v ?? 0), lo = Math.min(...V), hi = Math.max(...V), pad = Math.max((hi - lo) * .35, .01);
    return `<a class="mrow" href="${m.href}"><span class="mr-t"><b>${m.t}</b><small>${m.s}</small></span>${V.length > 1 ? `<span class="mr-b" aria-hidden="true">${V.map(v => `<i style="height:${Math.round(100 * (v - lo + pad) / (hi - lo + pad))}%"></i>`).join('')}</span>` : ''}<span class="mr-n"><b>${m.fmt(a)}</b>${b == null ? '' : `<small>${m.fmt(b)} avant</small>`}</span></a>`; };
  const link = (href: string, ic: string, t: string, sub: string) => `<a class="rowi" href="${href}"><span class="ico">${icon(ic)}</span><span class="body"><b>${t}</b><small>${sub}</small></span>${icon('chev', 'chev')}</a>`;
  return `<div class="tiles">${elo}</div>
    ${G.length >= 10 ? `<section class="grp"><h2>Ce que tu travailles</h2><div class="surf rp-card">${M.map(row).join('')}</div><p class="foot">Tes ${Math.min(LAST_N, G.length)} dernières rapides${old.length >= LAST_N ? `, contre les ${old.length} d'avant` : ''}. Touche une ligne pour t'y entraîner.</p></section>` : ''}
    <section class="grp"><div class="surf card list">${link('#/progres?v=chiffres', 'chart', 'Tous tes chiffres', 'Ta carte joueur, tes victoires, ta précision')}${link('#/progres?v=parties', 'restart', 'Toutes tes parties', plural(store.games.length, 'partie'))}</div></section>`;
}
/** Le nom de l'ouverture d'une partie : celui de ton cours quand elle en suit un (le même partout dans l'app), sinon celui de chess.com. */
const opName = (g: Game) => { const id = g.a?.branches?.[0], t = id && BR[id] && (g.a.status !== 'gap' || inOpening(g, BR)) ? BR[id].sys.titre : ''; if (!t) return ecoName(g.eco); const [a, ...r] = t.split(' : '); return shortName(r.length && /^les autres$/i.test(a.trim()) ? r.join(' : ') : a); };

export function viewGames(root: HTMLElement, tab?: PTab) {
  if (tab) ptab = tab;
  if (!store.games.length) {
    root.innerHTML = `${progHead()}<section class="empty"><p>Tes parties apparaissent ici après la première analyse de nuit, ou tout de suite avec « Mettre à jour ».</p></section>`; bindPull(root); return;
  }
  const tcs = [...new Set(store.games.map(g => g.tc))].filter(t => TC[t]);
  // On ne propose une période que si elle laisse de côté des parties : sinon elle afficherait la même chose que « Tout ».
  const oldest = Math.min(...store.games.map(g => g.t)), ageDays = (Date.now() / 1000 - oldest) / 86400;
  const periods: (readonly [number, string])[] = [...PERIODS.filter(([d]) => ageDays > d), [0, 'Tout']];
  if (!periods.some(([d]) => d === period)) period = 0;
  if (cadence !== 'all' && !tcs.includes(cadence)) cadence = 'all';
  const list = inScope(), pr = scopeProfile(list), card = playerCard(pr), facts = axisFacts(pr), ph = phaseAccuracy(list);
  const S = structureStats(list), weak = Object.entries(S).filter(([, o]) => o.n >= 3 && o.errMe - o.errOp > 2).sort((a, b) => (b[1].errMe - b[1].errOp) * b[1].n - (a[1].errMe - a[1].errOp) * a[1].n)[0];
  if (ptab === 'bilan') { root.innerHTML = `${progHead()}${progressHtml()}`; bindPull(root); root.querySelectorAll<HTMLElement>('.chart.elo').forEach(el => bindChart(el)); return; }
  const pickOne = (name: string, label: string, opts: readonly (readonly [string | number, string])[], cur: string | number) => `<label class="pickl"><span class="sr">${label}</span><select data-${name}>${opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select>${icon('chev')}</label>`;
  const filters = `<div class="frow1">${periods.length > 1 ? pickOne('period', 'Période', periods.map(([v, l]) => [v, v ? l : 'Toute la période'] as const), period) : ''}${tcs.length > 1 ? pickOne('tc', 'Cadence', [['all', 'Toutes cadences'], ...tcs.map(x => [x, TC[x]] as const)], cadence) : ''}</div>`;
  const elo = Object.entries(pr.elo).filter(([, p]) => p.length >= 3).sort((a, b) => b[1].length - a[1].length);
  const phase = (l: string, v: number | null) => v == null ? '' : `<span>${l}</span><span class="prog"><b style="width:${v}%"></b></span><b>${v}</b>`;
  // Les tuiles : un libellé, un chiffre, un petit dessin, une phrase. Les demi-tuiles vont par deux ; une demi-tuile seule prend toute la largeur.
  const pct = (a: number, n: number) => n ? Math.round((100 * a) / n) : 0;
  const wdlBar = (r: { n: number; w: number; d: number; l: number }) => `<div class="wdl-bar" role="img" aria-label="${r.w} gagnées, ${r.d} nulles, ${r.l} perdues">${r.w ? `<i class="w" style="flex:${r.w}"></i>` : ''}${r.d ? `<i class="d" style="flex:${r.d}"></i>` : ''}${r.l ? `<i class="l" style="flex:${r.l}"></i>` : ''}</div>`;
  const spark = (p: { e: number }[]) => { const es = p.map(x => x.e), mn = Math.min(...es), span = Math.max(20, Math.max(...es) - mn), k = p.length - 1;
    return `<svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path class="elo-line" vector-effect="non-scaling-stroke" d="${p.map((x, j) => `${j ? 'L' : 'M'}${((j / k) * 100).toFixed(1)},${(36 - ((x.e - mn) / span) * 32).toFixed(1)}`).join(' ')}"/></svg>`; };
  const delta = (p: { e: number }[]) => { const dlt = p[p.length - 1].e - p[0].e; return `<span class="res ${dlt >= 0 ? 'res-W' : 'res-L'}">${dlt >= 0 ? '+' : '−'}${Math.abs(dlt)}</span>`; };
  const half = (label: string, big: string, viz: string, note: string) => `<section class="surf card tile t2"><span class="tl">${label}</span><b class="tn">${big}</b>${viz}${note ? `<small>${note}</small>` : ''}</section>`;
  /** Deux demi-tuiles qui vont ensemble ; s'il n'y en a qu'une, elle prend toute la largeur. */
  const pair = (...t: (string | false | null | undefined)[]) => { const l = t.filter(Boolean) as string[]; return l.length === 1 ? l[0].replace('tile t2', 'tile t2 wide') : l.join(''); };
  const p0 = elo[0]?.[1], e1 = elo[1];
  const all = { n: list.length, w: list.filter(g => g.res === 'W').length, d: list.filter(g => g.res === 'D').length, l: list.filter(g => g.res === 'L').length };
  const color = (c: 'w' | 'b') => { const r = byColor(list, c); return r.n ? half(`Avec les ${c === 'w' ? 'Blancs' : 'Noirs'}`, `${pct(r.w, r.n)} %`, wdlBar(r), `de victoires sur ${plural(r.n, 'partie')}`) : ''; };
  const scoped = store.games.filter(g => !store.state.ignored[g.id] && (cadence === 'all' || g.tc === cadence)), D = byDay(scoped, 28), played = D.filter(x => x.n).length, top = Math.max(1, ...D.map(x => x.n));
  const cs = coldStart(list), mo = byMoment(list), best = [...mo].sort((x, y) => y.pct - x.pct)[0];
  const th = pr.tactics?.themes ?? [], thMax = Math.max(1, ...th.map(x => x[1]));
  const tiles = [
    p0 ? `<section class="surf card padded tile"><div class="elohead"><div><span class="tl">Elo en ${(TC[elo[0][0]] ?? elo[0][0]).toLowerCase()}</span><b>${p0[p0.length - 1].e}</b></div>${delta(p0)}</div>${eloChart(p0)}</section>` : '',
    pair(e1 && half(`Elo en ${(TC[e1[0]] ?? e1[0]).toLowerCase()}`, String(e1[1][e1[1].length - 1].e), spark(e1[1]), `${e1[1][e1[1].length - 1].e >= e1[1][0].e ? '+' : '−'}${Math.abs(e1[1][e1[1].length - 1].e - e1[1][0].e)} sur ${plural(e1[1].length, 'partie')}`),
      null),
    pair(half('Victoires', `${pct(all.w, all.n)} %`, wdlBar(all), `${all.w} gagnée${all.w > 1 ? 's' : ''}, ${all.l} perdue${all.l > 1 ? 's' : ''}`),
      pr.tactics && half('Précision', String(pr.tactics.acc), ph.o != null || ph.m != null ? `<div class="phases">${phase('Ouverture', ph.o)}${phase('Milieu', ph.m)}${phase('Finale', ph.f)}</div>` : '', '')),
    pair(color('w'), color('b')),
    pair(played > 0 && half('Tes 4 dernières semaines', plural(played, 'jour joué', 'jours joués'), `<div class="heat" role="img" aria-label="Parties par jour sur 28 jours, jusqu'à ${top} en une journée">${D.map(x => `<i${x.n ? ` style="--v:${Math.max(0.25, x.n / top).toFixed(2)}"` : ''}></i>`).join('')}</div>`, `Jusqu'à ${plural(top, 'partie')} en une journée`),
      cs && half('Début de session', `${cs.first} %`, `<div class="bars3" role="img" aria-label="${cs.first} % de victoires sur les 3 premières parties, ${cs.rest} % ensuite"><i class="${cs.first < cs.rest ? 'lo' : ''}" style="height:${cs.first}%"></i><i style="height:${cs.rest}%"></i></div>`, `de victoires sur tes 3 premières parties, ${cs.rest} % ensuite`)),
    mo.length >= 2 ? `<section class="surf card padded tile"><h2>Victoires selon le moment de la journée</h2><div class="cols" style="--n:${mo.length}">${mo.map(x => `<div class="${x === best ? 'best' : ''}"><b>${x.pct} %</b><span class="colbar"><i style="height:${x.pct}%"></i></span><span>${x.label}</span><small>${plural(x.n, 'partie')}</small></div>`).join('')}</div></section>` : '',
    punishTile(),
    '',   // les fautes les plus fréquentes sont dans « Ce qui te coûte des points » et dans l'onglet Fautes
  ];
  root.innerHTML = `
    ${filters}
    ${ptab === 'parties' ? `${list.length ? `<div class="surf card list" id="glist">${list.slice(0, shown).map(g => gameRow(g, '#/progres?v=parties')).join('')}</div>
      ${list.length > shown ? `<button class="btn block" id="bMore">Afficher ${Math.min(30, list.length - shown)} parties de plus</button>` : ''}` : '<p class="empty">Aucune partie sur cette période.</p>'}`
    : `${list.length ? `${card.overall != null ? `<a class="pcard" href="#/profil" aria-label="Ta carte joueur. Voir le détail">
      <div class="pcard-top"><div class="pcard-id"><b>${esc(String(store.state.settings.user || ''))}</b><span>${esc(card.type)}${card.best && card.worst ? ` : fort sur ${article(card.best)}, à travailler sur ${article(card.worst)}` : ''}</span></div>
        <div class="pcard-elo">${elo.slice(0, 2).map(([tc, p], k) => `<span class="${k ? 'out' : ''}">${TC[tc] ?? tc} ${p[p.length - 1].e}</span>`).join('')}</div></div>
      <div class="pcard-grid">${AXES.filter(([k]) => card.scores[k] != null).map(([k, l]) => `<div><b>${card.scores[k]}</b><span>${l}</span></div>`).join('')}</div>
      ${AXES.some(([k]) => card.scores[k] == null) ? `<p class="pcard-miss"><b>${AXES.filter(([k]) => card.scores[k] == null).map(([, l]) => l).join(', ')}</b> : pas encore assez de parties sur la période.</p>` : ''}
      <span class="pcard-more">Voir le radar et le détail${icon('chev')}</span></a>` : ''}` : ''}
    ${list.length ? `
    ${insightsHtml(list)}
    <section class="isec tsec"><h2>Tes chiffres</h2></section>
    <div class="tiles">${tiles.join('')}</div>
    <div class="surf card list">
      <a class="rowi" href="#/finales"><span class="ico">${icon('rook')}</span><span class="body"><b>Tes finales</b><small>${esc(endRecord().text || 'Gagnant, nul ou perdant : ce que dit la table, coup par coup')}</small></span>${icon('chev', 'chev')}</a>
      ${weak ? `<a class="rowi" href="#/wood?s=${weak[0]}"><span class="ico">${icon('pawn')}</span><span class="body"><b>À travailler : ${esc(STRUCT[weak[0]].name)}</b><small>${plural(weak[1].n, 'partie')}, ${Math.round(weak[1].errMe - weak[1].errOp)} points d'erreurs de plus que tes adversaires</small></span>${chev}</a>` : ''}
    </div>`
    : `<p class="empty">Aucune partie sur cette période.</p>`}`}`;
  root.querySelector<HTMLSelectElement>('[data-period]')?.addEventListener('change', e => { period = +(e.target as HTMLSelectElement).value; shown = 30; viewGames(root); });
  root.querySelector<HTMLSelectElement>('[data-tc]')?.addEventListener('change', e => { cadence = (e.target as HTMLSelectElement).value; shown = 30; viewGames(root); });
  root.querySelectorAll<HTMLElement>('.chart.elo').forEach(el => bindChart(el));
  const more = root.querySelector<HTMLButtonElement>('#bMore'); if (more) more.onclick = () => { shown += 30; const y = scrollY; viewGames(root); scrollTo(0, y); };
}

/** Détail de la carte joueur : le radar des six notes, puis chaque axe avec ce qui l'explique. */
export function viewProfile(root: HTMLElement) {
  const list = inScope(), pr = scopeProfile(list), card = playerCard(pr), facts = axisFacts(pr), t = pr.tactics, o = pr.opening, c = pr.clock, ti = pr.tilt;
  const egRec = endRecord().text;
  // les fautes relevées par le moteur en milieu de partie, sur les parties de la période
  const ids = new Set(list.map(g => g.id)), mid = store.faults.filter(f => ids.has(f.game) && f.phase === 'milieu de partie'), th: Record<string, number> = {}; for (const f of mid) th[f.theme] = (th[f.theme] || 0) + 1;
  const topT = Object.entries(th).sort((a, b) => b[1] - a[1])[0], phF = { m: mid.length, top: topT ? themeLabel(topT[0]) : '' };
  if (card.overall == null) { root.innerHTML = '<section class="empty"><p>Pas encore assez de parties sur cette période pour établir ton profil.</p></section>'; return; }
  const cx = 170, cy = 150, R = 104, pt = (i: number, r: number) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / AXES.length; return [cx + r * Math.cos(a), cy + r * Math.sin(a)].map(v => v.toFixed(1)).join(','); };
  const ring = (f: number) => `<polygon class="rd-grid" points="${AXES.map((_, i) => pt(i, R * f)).join(' ')}"/>`;
  // les étiquettes se placent autour du radar, quel que soit le nombre d'axes
  const lab = AXES.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / AXES.length; return [Math.round(cx + (R + 34) * Math.cos(a)), Math.round(cy + (R + 22) * Math.sin(a) - 4)]; });
  root.innerHTML = `
    <section class="surf card padded"><div class="elohead"><span class="label">${esc(card.type)}</span></div>
      <svg class="radar" viewBox="-36 -8 412 320" role="img" aria-label="Profil sur ${AXES.length} axes : ${AXES.map(([k, l]) => `${l.toLowerCase()} ${card.scores[k] ?? 'inconnu'}`).join(', ')}">
        ${[1, 0.75, 0.5, 0.25].map(ring).join('')}${AXES.map((_, i) => `<line class="rd-grid" x1="${cx}" y1="${cy}" x2="${pt(i, R).split(',')[0]}" y2="${pt(i, R).split(',')[1]}"/>`).join('')}
        <polygon class="rd-area" points="${AXES.map(([k], i) => pt(i, R * (card.scores[k] ?? 0) / 100)).join(' ')}"/>
        ${AXES.map(([k], i) => { const [x, y] = pt(i, R * (card.scores[k] ?? 0) / 100).split(','); return `<circle class="rd-dot" cx="${x}" cy="${y}" r="4"/>`; }).join('')}
        ${AXES.map(([k, l], i) => `<text class="rd-l" x="${lab[i][0]}" y="${lab[i][1]}">${l}</text><text class="rd-v" x="${lab[i][0]}" y="${lab[i][1] + 17}">${card.scores[k] ?? '–'}</text>`).join('')}
      </svg></section>
    <section class="grp"><h2>Axe par axe</h2><div class="surf card list axes">
      ${axis('Ouverture', String(card.scores.ouverture ?? '–'), facts.ouverture, card.scores.ouverture, `${plural(o.devs, 'sortie')}, ${plural(o.gaps, 'trou')}${o.wp10 != null ? `. Au coup 10, tu as en moyenne ${o.wp10} % de chances.` : '.'}`)}
      ${card.scores.milieu != null ? axis('Milieu de jeu', String(card.scores.milieu), facts.milieu, card.scores.milieu, `Sur ${plural(pr.phases!.nM, 'partie')} arrivées au milieu de partie.${phF.m ? ` ${plural(phF.m, 'faute relevée', 'fautes relevées')} dans cette phase${phF.top ? `, surtout : ${esc(phF.top.toLowerCase())}` : ''}. <a href="#/wood">Les rejouer</a>` : ''}`) : ''}
      ${card.scores.finale != null ? axis('Finale', String(card.scores.finale), facts.finale, card.scores.finale, `${egRec ? `D'après la table de finales : ${esc(egRec)}. ` : ''}<a href="#/finales">Voir tes finales</a>`) : ''}
      ${t && card.scores.tactique != null ? axis('Tactique', String(card.scores.tactique), facts.tactique, card.scores.tactique, `${String(t.mistakes).replace('.', ',')} erreur${t.mistakes >= 2 ? 's' : ''} par partie.${t.themes.length ? ` Fautes les plus fréquentes : ${t.themes.map(([k, v]) => `${k.toLowerCase()} (${v})`).join(', ')}.` : ''}`) : ''}
      ${card.scores.conversion != null ? axis('Conversion', String(card.scores.conversion), facts.conversion, card.scores.conversion, `Sur ${plural(pr.conversion!.n, 'partie')} où tu as eu au moins 80 % de chances à un moment.`) : ''}
      ${card.scores.resilience != null ? axis('Résilience', String(card.scores.resilience), facts.resilience, card.scores.resilience, `Sur ${plural(pr.resilience!.n, 'partie')} où tu es tombé à 20 % de chances ou moins. Entre 20 et 30 % sauvées, c'est habituel à ce niveau.`) : ''}
      ${card.scores.horloge != null ? axis('Horloge', String(card.scores.horloge), facts.horloge, card.scores.horloge, `${String(c.avgMove).replace('.', ',')} s par coup en moyenne.${c.fastBlunders != null ? ` ${c.fastBlunders} % de tes gaffes jouées en moins de 3 s, ${c.slowBlunders} % après 15 s ou plus.` : ''}${c.timeouts ? ` ${plural(c.timeouts, 'défaite')} au temps.` : ''}`) : ''}
      ${ti && card.scores.rythme != null ? axis('Rythme', String(card.scores.rythme), facts.rythme, card.scores.rythme, ti.afterTwoL ? `Après deux défaites d'affilée, tu gagnes ${ti.wrAfterTwoL} % des parties (${ti.afterTwoL}), contre ${pr.winRate} % en général.${ti.longSessions && ti.wrLongTail != null ? ` Au-delà de la 10ᵉ partie d'une session : ${ti.wrLongTail} %.` : ''}` : 'Pas encore de série de deux défaites.') : ''}
    </div></section>
    ${skillBlock(list)}
    <p class="foot">Chaque note est sur 100, sur une échelle fixe (pas un classement par rapport aux autres joueurs). La note globale est leur moyenne. ${plural(list.length, 'partie')}${period ? ` sur ${period} jours` : ''}.</p>`;
}

/* ---------- revue d'une partie ---------- */
const label = (k: ReviewClass) => `<span class="cls c-${k}"><i>${CLASS[k][1]}</i>${CLASS[k][0]}</span>`;

/** Titre et sous-titre de la revue. */
export function reviewTitle(id: string): [string, string] {
  const g = store.games.find(x => x.id === id); if (!g) return ['Partie', ''];
  return [`${RES[g.res]} contre ${g.opp}`, [day(g.t, true), TC[g.tc] ?? g.tc, opName(g)].filter(Boolean).join(', ')];
}

export function mountReview(root: HTMLElement, id: string, start: number | null, back: string): () => void {
  let disposed = false, board: Board | null = null, XS: ReturnType<typeof explorerSlot> | null = null;
  const onKey = (e: KeyboardEvent) => { if (XS?.active() || e.target instanceof HTMLInputElement) return; if (e.key === 'ArrowRight') go(+1); if (e.key === 'ArrowLeft') go(-1); };
  let go = (_d: number) => { /* remplacé une fois la partie chargée */ };
  root.innerHTML = `<p class="status">Chargement de la partie…</p>`;
  fullGame(id).then(g => {
    if (disposed) return;
    if (!g) { root.innerHTML = `<section class="empty"><p>Cette partie n'est plus sur cet appareil.</p><a class="btn" href="${back}">Retour</a></section>`; return; }
    if (!g.ev?.length) { root.innerHTML = `<section class="empty"><p>${g.st ? "L'analyse de cette partie n'a pas pu être chargée. Vérifie ta connexion." : "Cette partie n'est pas encore analysée : elle le sera cette nuit. Celles de ta dernière journée le sont tout de suite, dans le débrief."}</p><a class="btn" href="${back}">Retour</a></section>`; return; }
    const ev = g.ev, A = reviewGame({ ...g, ev }), me = g.color, n = A.R.length;
    let i = Math.max(0, Math.min(n, start ?? 0));
    const ref = g.a?.status === 'dev' && !devOk(g) && !store.state.fixed[g.id] ? refBranch(g, BR) : null;
    const mineWp = A.wpW.map(w => (me === 'w' ? w : 100 - w));
    const marks = A.R.filter(r => ['mistake', 'blunder', 'miss', 'brilliant'].includes(r.k)).map(r => ({ i: r.i + 1, cls: r.k, label: `${num(r.i)}${r.m.san} : ${CLASS[r.k][0].toLowerCase()}${r.me === me ? '' : " de l'adversaire"}` }));
    const errs = myErrors(g), hash = gameUrl(g.id, undefined, back), pc = (v: number | null) => v ?? '–';
    // les moments à montrer : tes erreurs d'abord, puis ce qui a le plus compté chez lui ou un beau coup ; quatre au plus, dans l'ordre de la partie
    const mom = [...errs.map(p => A.R[p]).sort((a, b) => b.loss - a.loss), ...A.key.filter(r => !errs.includes(r.i))].slice(0, 4).sort((a, b) => a.i - b.i);
    const lbl = (j: number) => (j ? `${num(j - 1)}${A.M[j - 1].san} : ${Math.round(mineWp[j])} % pour toi` : `Départ : ${Math.round(mineWp[0])} %`);
    /** Un appui près d'un point de la courbe tombe sur ce moment. */
    const snap = (j: number) => { const near = marks.map(m => m.i).sort((a, b) => Math.abs(a - j) - Math.abs(b - j))[0]; return near != null && Math.abs(near - j) <= Math.max(1, n * .05) ? near : j; };
    /** « Analyse » : la partie d'un coup d'oeil. Précision de chacun par phase, courbe, moments clés à toucher, et rejouer ses erreurs à la suite. */
    const analysis = () => { const [title, sub] = reviewTitle(g.id), cols = ([['o', 'Ouverture'], ['m', 'Milieu'], ['e', 'Finale']] as const).filter(([p]) => A.phAcc[p] != null || A.phOpp[p] != null), row = (who: string, cls: string, t: number | null, P: typeof A.phAcc) => `<tr class="${cls}"><th scope="row">${who}</th><td>${pc(t)} %</td>${cols.map(([p]) => `<td>${pc(P[p])}</td>`).join('')}</tr>`;
      const tr = troubleIn(g), links = `${ref ? `<a href="#/seance?l=${ref}&r=${encodeURIComponent(hash)}">Rejouer la ligne</a>` : ''}`;
      return `<div class="anl">
        <header><div class="an-h"><h1>${esc(title)}</h1>${g.url?.startsWith('http') ? `<span class="rvlinks"><a href="${esc(g.url)}" target="_blank" rel="noopener">Chess.com</a></span>` : ''}</div><p class="an-s">${esc(sub)}</p>${links ? `<p class="rvlinks">${links}</p>` : ''}</header>
        <table class="an-t"><thead><tr><th>Précision</th><th scope="col">Partie</th>${cols.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${row('Toi', 'me', A.acc[me], A.phAcc)}${row('Lui', '', A.acc[me === 'w' ? 'b' : 'w'], A.phOpp)}</tbody></table>
        <section><div class="an-h"><h2>Tes chances de gain</h2><a class="an-f" href="#/film/${encodeURIComponent(g.id)}?r=${encodeURIComponent(hash)}">${icon('play')}Le film</a></div>${advantageChart(mineWp, marks, lbl)}</section>
        ${mom.length ? `<section><h2>Moments clés</h2><div class="an-k">${mom.map(r => { const a = Math.round(mineWp[r.i]), b = Math.round(mineWp[r.i + 1]);
          return `<button data-k="${r.i + 1}">${`<span class="cls c-${r.k}"><i>${CLASS[r.k][1]}</i></span>`}<span><b>${num(r.i)}${esc(r.m.san)}</b><small>${CLASS[r.k][0]}${r.me === me ? (r.t != null && r.loss >= 10 ? `, en ${Math.round(r.t)} s` : '') : ' adverse'}</small></span><span class="chg">${Math.abs(a - b) < 3 ? `${b} %` : `${a} %${icon('arrow')}<b class="${b < a ? 'down' : 'up'}">${b} %</b>`}</span>${icon('chev', 'chev')}</button>`; }).join('')}</div></section>` : ''}
        <div class="an-go${tr ? ' two' : ''}">${tr ? `<a class="btn" href="${arenaUrl(tr.sys, g.id, hash)}">Refaire l'ouverture</a>` : ''}${errs.length ? `<a class="btn pri" href="#/partie/${encodeURIComponent(g.id)}/refaire/${errs[0]}?s=1&r=${encodeURIComponent(back)}">${tr ? `Rejouer ${plural(errs.length, 'erreur')}` : errs.length > 1 ? `Rejouer tes ${errs.length} erreurs` : 'Rejouer ton erreur'}</a>` : `<button class="btn pri" data-k="0">${tr ? 'Coup par coup' : 'Revoir coup par coup'}</button>`}</div></div>`; };
    root.innerHTML = `<div id="anl" hidden></div><div class="trainer review" id="cbc">
      <div class="tboard">
        <div class="mstrip" id="strip" role="list" aria-label="Coups de la partie"><button class="mc" data-i="0" role="listitem">Départ</button>${A.R.map(r => `<button class="mc${NOTABLE.includes(r.k) ? ' c-' + r.k : ''}" data-i="${r.i + 1}" role="listitem">${r.i % 2 === 0 ? `<span class="n">${r.i / 2 + 1}.</span>` : ''}${esc(r.m.san)}${NOTABLE.includes(r.k) ? `<i>${CLASS[r.k][1]}</i>` : ''}</button>`).join('')}</div>
        <div class="bwrap"><div class="evbar${g.color === 'b' ? ' b' : ''}" aria-hidden="true"><b id="evb"></b></div><div id="board"></div></div>
      </div>
      <div class="tside"><div id="xp" hidden></div><div id="rv" class="rvside">
        <div class="coachb" id="coach" aria-live="polite"></div>
        ${advantageChart(mineWp, marks, lbl)}
        <div class="actions rvbar" id="rvbar"><button class="btn" data-to="prev" aria-label="Coup précédent">${icon('back')}</button><span id="mid"></span><button class="btn" data-to="next" aria-label="Coup suivant">${icon('chev')}</button></div>
      </div></div></div>`;
    const coach = $('#coach', root), movesEl = $('#strip', root), mid = $('#mid', root), evb = $('#evb', root), chart = root.querySelector<HTMLElement>('.chart.adv')!;
    board = new Board($('#board', root), { movable: () => XS?.active()?.movable() ?? null, onMove: m => XS?.active()?.onMove(m) });
    /** Explorateur depuis la position affichée : la suite de la partie, ou tes propres coups (le moteur donne la sienne). */
    const exploreOpts = () => ({ fen: A.F[i], orient: me, lines: [{ label: 'Suite de la partie', sans: A.M.slice(i, i + 10).map(m => m.san) }] });
    const draw = (animate = false) => {
      const r = i > 0 ? A.R[i - 1] : null, game = new Chess(A.F[i]);
      board!.set(game, me, r?.m ?? null, animate);
      const best = r && r.loss >= 5 ? ev[r.i].b : null;
      board!.overlay({
        arrows: best && best !== r!.m.from + r!.m.to + (r!.m.promotion || '') ? [{ from: best.slice(0, 2), to: best.slice(2, 4), cls: 'best' }] : [],
        badge: r && !['good', 'excellent', 'book'].includes(r.k) ? { sq: r.m.to, text: CLASS[r.k][1], cls: r.k, label: CLASS[r.k][0] } : null,
      });
      setAdvantageCursor(chart, i);
      movesEl.querySelectorAll('.mc').forEach(el => el.classList.toggle('cur', +(el as HTMLElement).dataset.i! === i));
      const cur = movesEl.querySelector<HTMLElement>('.mc.cur'); if (cur) movesEl.scrollTo({ left: cur.offsetLeft - movesEl.clientWidth / 2 + cur.offsetWidth / 2, behavior: 'smooth' });
      evb.style.height = `${Math.round(mineWp[i])}%`;
      // bouton du milieu : retrouver le bon coup sur ta faute, sinon aller au moment clé suivant
      const nextKey = A.key.find(k => k.i + 1 > i), retry = r && r.me === me && r.loss >= 10 && ev[r.i].b;
      mid.innerHTML = retry ? `<a class="btn pri" href="#/partie/${encodeURIComponent(g.id)}/refaire/${r!.i}">Retrouver le bon coup</a>`
        : nextKey ? `<button class="btn" data-k="${nextKey.i + 1}">Moment clé suivant</button>` : '';
      mid.querySelector<HTMLButtonElement>('[data-k]')?.addEventListener('click', e => to(+(e.currentTarget as HTMLElement).dataset.k!));
      if (!r) { coach.innerHTML = '<p class="rvlab"><b>Départ</b></p><p class="rvtext">Avance avec les flèches, ou touche un point de la courbe.</p>'; return; }
      const mine = r.me === me, my = (w: number) => Math.round(me === 'w' ? w : 100 - w);
      // les chances (de ton point de vue) quand le coup change quelque chose, l'évaluation sinon
      const side = r.loss >= 5 ? `<span class="chg">${my(A.wpW[r.i])} %${icon('arrow')}<b class="${my(A.wpW[r.i + 1]) < my(A.wpW[r.i]) ? 'down' : 'up'}">${my(A.wpW[r.i + 1])} %</b></span>` : `<span class="ev">${evalText(ev[r.i + 1], me)}</span>`;
      coach.innerHTML = `<p class="rvlab">${label(r.k)}<b>${num(r.i)}${esc(r.m.san)}</b>${mine ? '' : '<span class="who">adversaire</span>'}${side}</p><p class="rvtext">${tight(esc(commentMove({ color: me, ev }, A, r, true)))}</p>`;
    };
    go = d => { const j = Math.max(0, Math.min(n, i + d)); if (j !== i) { i = j; draw(d === 1); } };
    const to = (j: number) => { i = Math.max(0, Math.min(n, j)); draw(); };
    $('#rvbar', root).addEventListener('click', e => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-to]')?.dataset.to; if (t) go(t === 'next' ? 1 : -1); });
    movesEl.addEventListener('click', e => { const j = (e.target as HTMLElement).closest<HTMLElement>('.mc')?.dataset.i; if (j) to(+j); });
    // sur la courbe, un appui près d'un point tombe sur ce moment
    bindChart(chart, j => to(snap(j)));
    XS = explorerSlot(board, () => $('#rv', root), () => $('#xp', root), exploreOpts, () => draw());
    // les deux onglets, dans la barre du haut : passer de l'un à l'autre garde le coup où l'on en est
    const anl = $('#anl', root), cbc = $('#cbc', root), seg = document.querySelector<HTMLElement>('#hright')!; anl.innerHTML = analysis();
    seg.innerHTML = `<span class="hseg" role="tablist">${[['a', 'Analyse'], ['c', 'Coup par coup']].map(([k, l]) => `<button role="tab" data-tab="${k}">${l}</button>`).join('')}</span>`;
    const tab = (k: string, j?: number) => { const moves = k === 'c'; anl.hidden = moves; cbc.hidden = !moves; XS!.available(moves);
      seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === k)));
      history.replaceState(history.state, '', gameUrl(g.id, moves ? j ?? i : undefined, back)); if (moves) to(j ?? i); };
    seg.onclick = e => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab; if (k) tab(k); };
    anl.addEventListener('click', e => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k; if (k) tab('c', +k); });
    bindChart(anl.querySelector<HTMLElement>('.chart.adv')!, j => tab('c', snap(j)));
    tab(start == null ? 'a' : 'c');
  }).catch(err => { if (!disposed) root.innerHTML = `<section class="empty"><p>${esc((err as Error).message)}</p><a class="btn" href="${back}">Retour</a></section>`; });
  document.addEventListener('keydown', onKey);
  return () => { disposed = true; XS?.destroy(); board?.destroy(); document.removeEventListener('keydown', onKey); };
}

/** Tes erreurs d'une partie, dans l'ordre où elles sont arrivées : ce que « Rejouer tes erreurs » enchaîne. */
export function myErrors(g: Game): number[] {
  if (!g.ev) return []; const A = reviewGame({ ...g, ev: g.ev });
  return A.R.filter(r => r.me === g.color && r.loss >= 10 && ['mistake', 'blunder', 'miss'].includes(r.k) && retryFault(g.id, r.i)).map(r => r.i);
}
export const errorsOf = (id: string) => { const g = store.games.find(x => x.id === id); return g ? myErrors(g) : []; };

/** Exercice « Retrouver le bon coup » sur un coup de la partie. */
export function retryFault(id: string, ply: number): Fault | null {
  const g = store.games.find(x => x.id === id); const ev = g?.ev; if (!g || !ev?.[ply] || !ev[ply + 1]) return store.faults.find(f => f.id === `${id}:${ply}`) ?? null;   // sans évaluations sur l'appareil, la faute enregistrée suffit
  const A = reviewGame({ ...g, ev }), r = A.R[ply]; if (!r) return null;
  const raw = (x: typeof ev[number]) => ({ cp: x.c, mate: x.m, best: x.b, pv: x.p?.length ? x.p : [x.b].filter((u): u is string => !!u) });
  const m = tryMove(new Chess(A.F[ply]), uciToObj(r.m.from + r.m.to + (r.m.promotion || ''))); if (!m) return null;
  return buildFault(g, ply, A.F[ply], m, raw(ev[ply]), raw(ev[ply + 1]), r.wb, r.wa);
}
