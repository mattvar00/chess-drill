/** Le débrief de ta dernière journée : une carte pour la journée, puis une carte par partie, sur son moment. */
import { drawIn } from '../ui/motion';
import { buildFault, replay } from '../core/analysis';
import { causeOf, CAUSES, dayFacts, dayStory, dayWords, eloPath, lostEarly, momentOf, playDays, range, runOf, whyLost, WON, type Moment } from '../core/debrief';
import type { Game } from '../core/types';
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { myWp } from '../core/stats';
import { miniFen } from '../ui/board';
import { esc, icon } from '../ui/dom';
import { fullGame } from './api';
import { gameUrl } from './games';
import { filmCard, playInline } from './film';
import { DEBRIEF, failed, waiting } from './quick';
import { store } from './store';
import { here } from './nav';

const RES: Record<string, string> = { W: 'Victoire', D: 'Nulle', L: 'Défaite' };
/** Pourquoi la partie a tourné, en quelques mots (d'après core/analysis.ts, faultTheme). */
export const WHY: Record<string, string> = { 'Pièce en prise oubliée': 'Une pièce en prise oubliée', 'Pièce déposée en prise': 'Une pièce posée en prise', 'Pièce mise en prise': 'Une pièce laissée en prise',
  'Pièce à prendre': 'Une pièce à prendre, pas vue', 'Capture gagnante ratée': 'Une prise gagnante, pas vue', 'Échec gagnant raté': 'Un échec gagnant, pas vu', 'Échec adverse ignoré': 'Un échec adverse, pas vu',
  'Pion perdu': 'Un pion donné', 'Menace ignorée': 'Une menace, pas vue', 'Mat adverse ignoré': 'Un mat, pas vu', 'Mat raté': 'Un mat à jouer, pas vu', 'Tactique ratée': 'Une tactique, pas vue', 'Mauvaise reprise': 'La mauvaise reprise' };
export const playedDays = () => playDays(store.games, store.state.ignored);
const when = (t: number) => { const d = new Date(t * 1000), a = new Date(d), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); const k = Math.round((b.getTime() - a.getTime()) / 864e5);
  return k <= 0 ? "Aujourd'hui" : k === 1 ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()); };

/** La faute déjà enregistrée pour ce coup : elle suffit à l'expliquer quand les évaluations de la partie ne sont pas sur l'appareil. */
const faultAt = (g: Game, ply: number) => store.faults.find(f => f.id === `${g.id}:${ply}`);
/** La partie en une courbe : tes chances du début à la fin, vert au-dessus de l'égalité, rouge en dessous, un point sur le moment clé. */
function curve(g: Game, m: Moment | null, cls = ''): string { const w = myWp(g); return w ? curveOf(w, m ? m.ply + 1 : -1, cls) : '<span class="cv off"></span>'; }
/** La même courbe pour n'importe quelle suite de chances ; `k` : où poser le point. */
export function curveOf(w: number[], k: number, cls = ''): string {
  const n = Math.max(1, w.length - 1), y = (v: number) => (4 + (100 - v) * .92).toFixed(1), pts = w.map((v, i) => `${(100 * i / n).toFixed(1)},${y(v)}`);
  return `<span class="cv ${cls}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="cv-a" d="M0,50 L${pts.join(' L')} L100,50 Z"/><path class="cv-l" vector-effect="non-scaling-stroke" d="M${pts.join(' L')}"/></svg>${k > 0 ? `<i style="left:${(100 * k / n).toFixed(1)}%;top:${y(w[k])}%"></i>` : ''}</span>`;
}
/** Les deux couleurs de toutes les courbes, posées une fois par écran. */
export const CURVE_INK = `<svg class="cv-ink" aria-hidden="true"><defs>${[['cvl', 1], ['cva', .3]].map(([id, o]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset=".5" stop-color="var(--ok)" stop-opacity="${o}"/><stop offset=".5" stop-color="var(--bad)" stop-opacity="${o}"/></linearGradient>`).join('')}</defs></svg>`;

/** Le premier coup d'une suite écrite, en coordonnées : la réponse qui punit, quand les évaluations ne sont pas sur l'appareil. */
const replyIn = (fen: string, line?: string): string | undefined => { const s = line?.split(/\s+/)[0]?.replace(/^\d+\.+/, ''), m = s ? tryMove(new Chess(fen), s) : null; return m ? uciOf(m) : undefined; };
/** La scène d'un moment : la position, le coup joué, la réponse qui le punit, et le bon coup. */
export interface Scene { fens: [string, string, string]; played: Move; reply: Move | null; best: Move | null }
export function sceneOf(g: Game, m: Moment, fen: string): Scene {
  const uci = (f: string, u?: string | null): [Move | null, string] => { if (!u) return [null, f]; const c = new Chess(f), x = tryMove(c, uciToObj(u)); return [x, c.fen()]; };
  const c = new Chess(fen), played = c.move(g.sans[m.ply]), [reply, f2] = uci(c.fen(), g.ev?.[m.ply + 1]?.b ?? replyIn(c.fen(), faultAt(g, m.ply)?.played.refut)), [best] = uci(fen, g.ev?.[m.ply]?.b ?? faultAt(g, m.ply)?.best.uci);
  return { fens: [fen, c.fen(), f2], played, reply, best: best && best.san !== played.san ? best : null };
}
/** Le titre : la cause de la bascule pour une partie non gagnée, la façon de gagner sinon. */
export function why(g: Game, m: Moment | null, fens: string[], moves: ReturnType<typeof replay>['moves']): string {
  const r = range(g)!;
  if (g.res === 'W') return r[1] <= 100 - WON ? 'Revenu de loin' : (g.st?.acc ?? 0) >= 90 && r[1] >= 40 ? 'Partie maîtrisée' : 'Son erreur, bien exploitée';
  if (!m) return g.rr === 'timeout' ? 'Perdue au temps' : 'Aucune grosse erreur';
  if (lostEarly(g) && m.ply < 24) return "Compromise dès l'ouverture";
  if (!g.ev) return WHY[faultAt(g, m.ply)?.theme ?? ''] ?? 'Le coup qui a tout changé';
  const raw = (x: NonNullable<Game['ev']>[number]) => ({ cp: x.c, mate: x.m, best: x.b, pv: x.p?.length ? x.p : [x.b].filter((u): u is string => !!u) });
  const f = buildFault(g, m.ply, fens[m.ply], moves[m.ply], raw(g.ev[m.ply]), raw(g.ev[m.ply + 1]), m.before, m.after, moves[m.ply - 1]);
  return (f && WHY[f.theme]) || 'Le coup qui a tout changé';
}
export function gameKick(g: Game): string {
  return `<p class="fkick"><span class="res res-${g.res}">${RES[g.res]}</span><span class="dbo">${esc(g.opp)} <span class="dim">${g.oppElo || ''}</span></span>${g.st?.acc != null ? `<span class="dba" title="Ta précision">${g.st.acc} %</span>` : ''}</p>`;
}
/** Une partie sans film pour l'instant : pas encore analysée, ou ses évaluations ne sont pas sur l'appareil. */
function gameCard(g: Game, back: string): string {
  const { fens, moves } = replay(g.sans), m = g.st ? momentOf(g) : null;
  if (!g.st) return `${gameKick(g)}<div class="fboard"><span class="mwrap off">${miniFen(fens[Math.min(20, fens.length - 1)], g.color)}</span></div><div class="ftext"><h2>${failed.engine ? 'Pas encore analysée' : 'Analyse en cours'}</h2><p>${failed.engine ? "Le moteur ne démarre pas sur cet appareil. L'analyse de la nuit s'en chargera." : 'Le moteur lit la partie.'}</p></div>`;
  return `${gameKick(g)}<div class="fboard"><span class="mwrap">${miniFen(m ? fens[m.ply + 1] : fens[fens.length - 1], g.color)}</span></div>
    <div class="ftext dbt"><h2>${why(g, m, fens, moves)}</h2>${m ? `<p class="dbs">${m.before} % ${icon('arrow')} ${m.after} % au ${Math.floor(m.ply / 2) + 1}ᵉ coup</p>` : ''}</div>
    <div class="actions"><a class="btn" href="${gameUrl(g.id, undefined, back)}">L'analyse</a></div>`;
}
/** Le film d'une partie, dans sa carte (app/film.ts) ; la toucher l'ouvre en grand. */
function poster(g: Game | undefined, j: number): string {
  if (!g) return '';
  return `<a class="poster" href="#/film/${encodeURIComponent(g.id)}${j ? `?r=${encodeURIComponent('#/?j=' + j)}` : ''}" aria-label="Le film en grand : ${RES[g.res].toLowerCase()} contre ${esc(g.opp)}"><b class="po-h">${RES[g.res]} contre ${esc(g.opp)}</b><span class="fl-stage" data-film="${esc(g.id)}"></span></a>`;
}
/** Au-delà, une vignette par partie ne se lit plus : chaque partie devient un roi, debout s'il a gagné, couché s'il a perdu. */
const MANY = 8;
const KING = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 2h2v2h2v2h-2v2.2c3.8.2 6.4 1.9 6.4 4.9 0 2.300-1.500 3.700-3 5v2.900H7.600v-2.900c-1.500-1.300-3-2.700-3-5 0-3 2.600-4.700 6.400-4.900V6H9V4h2z"/></svg>';
/** La journée, un roi par partie, dans l'ordre. Quand le titre parle d'une série, elle seule est en pleine couleur. */
function kings(p: { games: Game[] }, at: number, story: string): string {
  const s = /défaites de suite/.test(story) ? runOf(p, 'L') : /victoires de suite/.test(story) ? runOf(p, 'W') : null;
  return `<div class="kings${s ? ' one' : ''}">${p.games.map((g, i) => `<button type="button" class="kg r-${g.res}${s && i >= s[0] && i <= s[1] ? ' in' : ''}" data-i="${i}" aria-pressed="${i === at}" aria-label="${RES[g.res]} contre ${esc(g.opp)}">${g.res === 'D' ? '<b>½</b>' : KING}</button>`).join('')}</div>`;
}
/** Pourquoi les défaites de la journée, puis de quoi y retourner : le constat et le geste dans la même carte. */
function losses(day: Game[], q: string, again: (lost: string[]) => string): string {
  const W = whyLost(day), n = W.reduce((a, x) => a + x.games.length, 0); if (n < 2) return '';
  // quatre lignes au plus : les raisons les plus rares se regroupent
  const cut = W.length > 4 ? 3 : 4, rows = W.slice(0, cut).map(x => ({ c: x.cause as string, k: x.games.length, t: CAUSES[x.cause] })), rest = W.slice(cut); if (rest.length) rows.push({ c: rest.map(x => x.cause).join(), k: rest.reduce((a, x) => a + x.games.length, 0), t: 'Autres raisons' });
  return `<section class="surf dcard"><h2>${n} parties à retourner</h2>${rows.map(x => `<a class="dc-r" href="#/debrief?${q}c=${x.c}"><b>${x.k}</b><span>${x.t}</span>${icon('chev', 'chev')}<i style="--w:${(100 * x.k / n).toFixed(1)}%"></i></a>`).join('')}${again(W.flatMap(x => x.games.map(g => g.id)))}</section>`;
}
/**
 * La page d'accueil : une journée de parties, en quatre blocs. Le film d'une partie, la journée (ses vignettes, ou son trajet quand il y en a
 * beaucoup), pourquoi j'ai perdu avec ma revanche, puis mes ouvertures. `play` : la revanche, sur les parties perdues qu'on lui donne, ou la carte habituelle.
 */
export function dayPage(root: HTMLElement, j: number, play: (lost?: string[]) => string, openings: string, tools: string): void {
  const days = playedDays(); j = Math.max(0, Math.min(days.length - 1, j)); const day = days[j];
  const f = dayFacts(day, store.games), left = j ? 0 : waiting().length, words = f.ready ? dayWords(f) : [], q = j ? `j=${j}&` : '';
  const nav = (k: number, ic: string, label: string, on: boolean) => on ? `<a class="hicon${ic === 'back' ? '' : ' nx'}" href="#/${k ? `?j=${k}` : ''}" aria-label="${label}">${icon(ic)}</a>` : '';
  const de = f.elo ? f.elo[1] - f.elo[0] : 0, path = day.length > MANY ? eloPath(day, store.games) : null, long = path && path.games.length > MANY ? path : null;
  const first = long ? [...long.games].reverse().find(g => g.st && momentOf(g)) : day.find(g => g.st && momentOf(g)), n = (k: number, one: string, many: string) => k ? `<span><b>${k}</b> ${k > 1 ? many : one}</span>` : '';
  const score = `<p class="dy-k"><span class="dy-r">${n(f.w, 'gagnée', 'gagnées')}${n(f.d, 'nulle', 'nulles')}${n(f.l, 'perdue', 'perdues')}</span>${f.elo ? `<b>${f.elo[1]} Elo (${de > 0 ? '+' : de < 0 ? '−' : ''}${Math.abs(de)})</b>` : ''}</p>`;
  const reading = left && !failed.engine ? `<p class="dy-k">Analyse en cours : ${day.length - left} sur ${day.length}.</p>` : '';
  const after = losses(day, q, play) || play();
  root.innerHTML = `${CURVE_INK}<header class="pagehead dy-h"><h1>${when(day[0].t)}</h1><span class="dy-t">${nav(j + 1, 'back', 'Journée précédente', j + 1 < days.length)}${nav(j - 1, 'chev', 'Journée suivante', j > 0)}${tools}</span></header>
    <section class="dy">
      ${poster(first, j)}
      <p class="dy-w">${long ? dayStory(long) : words[0] ?? `${day.length} partie${day.length > 1 ? 's' : ''}, le moteur les lit.`}</p>
      ${long ? kings(long, Math.max(0, first ? long.games.indexOf(first) : long.games.length - 1), dayStory(long)) : `<div class="cvgrid">${day.map((g, i) => `<a class="cvt r-${g.res}" style="--i:${i}" href="#/debrief?${q}g=${encodeURIComponent(g.id)}" aria-label="${RES[g.res]} contre ${esc(g.opp)}${g.st?.acc != null ? '' : ', pas encore analysée'}">${curve(g, g.st ? momentOf(g) : null)}</a>`).join('')}</div>`}
      ${score}${reading}
    </section>
    <div class="dy-next">${after}${openings}</div>
    <a class="quiet dy-all" href="#/progres?v=parties">Toutes les parties</a>`;
  const film = () => { const fl = root.querySelector<HTMLElement>('[data-film]'); if (fl) playInline(fl, fl.dataset.film!); }; film();
  const K = root.querySelector<HTMLElement>('.kings');
  if (long && K) { let settle: ReturnType<typeof setTimeout> | undefined, now = +(K.querySelector<HTMLElement>('[aria-pressed=true]')?.dataset.i ?? -1);
    // toucher un roi, ou glisser de l'un à l'autre : le nom suit tout de suite, le film quand le doigt se pose
    const to = (k: number) => { const g = long.games[k]; if (!g || k === now) return; now = k; K.querySelectorAll('.kg').forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
      const old = root.querySelector<HTMLElement>('.poster'), h = old?.querySelector('.po-h'); if (h) h.textContent = `${RES[g.res]} contre ${g.opp}`; old?.classList.add('swap'); clearTimeout(settle);
      settle = setTimeout(() => { if (!root.isConnected || !g.st || !momentOf(g)) return; const t = document.createElement('template'); t.innerHTML = poster(g, j); const next = t.content.firstElementChild!; if (old?.isConnected) old.replaceWith(next); else root.querySelector('.dy')?.prepend(next); film(); }, 260); };
    const under = (x: number, y: number) => { const b = document.elementFromPoint(x, y)?.closest<HTMLElement>('.kg'); if (b && K.contains(b)) to(+b.dataset.i!); };
    K.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('.kg'); if (b) to(+b.dataset.i!); }); K.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') under(e.clientX, e.clientY); }); }
  drawIn(root, `jour:${day.map(g => g.id + (g.st ? 1 : 0)).join()}`, '.cvt .cv, .dcard');
}

/** Les cartes d'une journée, une par partie : on glisse de l'une à l'autre. `only` : seulement les défaites de ces raisons (séparées par une virgule). */
export function viewDebrief(root: HTMLElement, j = 0, at: string | null = null, onCount?: (i: number, n: number) => void, only: string | null = null): () => void {
  const html = new Map<string, string>(); const films = new Map<string, (on: boolean) => void>(); let day: Game[] = [], first = true, gone = false, settle: ReturnType<typeof setTimeout> | undefined, later: ReturnType<typeof setTimeout> | undefined;
  const feed = () => root.querySelector<HTMLElement>('#feed'), dayUrl = () => `#/debrief?${j ? `j=${j}&` : ''}${only ? `c=${only}&` : ''}g=`;
  const paint = () => {
    const all = playedDays()[j] ?? [], next = only ? all.filter(g => only.split(',').includes(causeOf(g) ?? '-')) : all, same = !first && next.length === day.length && next.every((g, i) => g.id === day[i].id); day = next;
    if (!day.length) { root.innerHTML = '<section class="empty"><p>Tes parties apparaîtront ici juste après les avoir jouées.</p></section>'; return; }
    if (!same) { const keep = first ? at : day[Math.round((feed()?.scrollTop ?? 0) / Math.max(1, feed()?.clientHeight ?? 1))]?.id;
      root.innerHTML = `${CURVE_INK}<div class="feed dbf" id="feed">${day.map(g => `<section class="fcard" data-k="${esc(g.id)}"></section>`).join('')}</div>`; html.clear(); films.clear();
      const k = Math.max(0, day.findIndex(g => g.id === keep)); day.forEach((g, i) => { feed()!.children[i].innerHTML = gameKick(g); }); put(day[k], k); if (k > 0) feed()!.children[k].scrollIntoView({ block: 'start' });
      const count = () => onCount?.(Math.min(day.length, Math.round(feed()!.scrollTop / Math.max(1, feed()!.clientHeight)) + 1), day.length); feed()!.addEventListener('scroll', () => { count(); put(day[here0()], here0()); clearTimeout(settle); settle = setTimeout(() => { play(); near(); }, 160); }, { passive: true }); count(); first = false; play(); near(); return; }
    // seules les cartes qui ont changé sont redessinées : on peut lire pendant que l'analyse avance
    day.forEach((g, i) => { if (html.has(g.id)) put(g, i); }); near();
  };
  const here0 = () => Math.max(0, Math.min(day.length - 1, Math.round((feed()?.scrollTop ?? 0) / Math.max(1, feed()?.clientHeight ?? 1))));
  /** Une carte coûte cher à préparer : celle à l'écran d'abord, puis ses voisines, une à la fois et sans bloquer l'appui suivant. Sur grand écran, toutes. */
  function near(): void { clearTimeout(later); later = setTimeout(() => { if (gone || !feed()) return; const k = here0(), all = innerWidth >= 900, i = day.map((_, i) => i).sort((a, b) => Math.abs(a - k) - Math.abs(b - k)).find(i => !html.has(day[i].id) && (all || Math.abs(i - k) <= 1)); if (i != null) { put(day[i], i); near(); } }, 120); }
  const put = (g: Game, i: number) => { const key = `${g.st ? 1 : 0}${g.ev?.length ?? 0}${failed.engine}`; if (html.get(g.id) === key) return; html.set(g.id, key);
    const card = feed()!.children[i] as HTMLElement, back = dayUrl() + encodeURIComponent(g.id), film = g.st ? filmCard(card, g, gameKick(g), back) : null;
    if (film) films.set(g.id, film); else card.innerHTML = gameCard(g, back); if (!first) play(); };
  /** Le film de la carte à l'écran se joue, les autres attendent. Sur grand écran, toutes les cartes sont visibles : la première non vue. */
  function play(): void { const F = feed(); if (!F || gone) return; const k = Math.round(F.scrollTop / Math.max(1, F.clientHeight)), id = (F.children[k] as HTMLElement | undefined)?.dataset.k; if (id && !first) here(dayUrl() + encodeURIComponent(id)); films.forEach((run, x) => run(x === id)); }
  window.addEventListener(DEBRIEF, paint); paint();
  // parties analysées la nuit : leurs évaluations se chargent une à une, pour l'explication complète
  void (async () => { for (const g of day) { if (gone) return; if (g.st && !g.ev?.length) { try { if ((await fullGame(g.id))?.ev?.length && !gone) paint(); } catch { return; } } } })();
  return () => { gone = true; clearTimeout(settle); clearTimeout(later); films.forEach(run => run(false)); window.removeEventListener(DEBRIEF, paint); };
}

/** Des moments choisis, chacun en film, à faire défiler : les dérapages d'une ouverture se regardent comme une journée. */
export function viewReel(root: HTMLElement, items: { g: Game; m: Moment }[], at: string | null, backOf: (id: string) => string, onCount: (i: number, n: number) => void): () => void {
  if (!items.length) { root.innerHTML = '<section class="empty"><p>Rien à montrer ici pour l\'instant.</p></section>'; return () => { /* rien à nettoyer */ }; }
  root.innerHTML = `${CURVE_INK}<div class="feed dbf" id="feed">${items.map(() => '<section class="fcard"></section>').join('')}</div>`;
  const F = root.querySelector<HTMLElement>('#feed')!, runs: (((on: boolean) => void) | null | undefined)[] = []; let settle: ReturnType<typeof setTimeout> | undefined, later: ReturnType<typeof setTimeout> | undefined;
  const k = () => Math.max(0, Math.min(items.length - 1, Math.round(F.scrollTop / Math.max(1, F.clientHeight)))), put = (i: number) => { if (runs[i] === undefined) runs[i] = filmCard(F.children[i] as HTMLElement, items[i].g, gameKick(items[i].g), backOf(items[i].g.id), items[i].m); };
  const near = () => { clearTimeout(later); later = setTimeout(() => { const c = k(), all = innerWidth >= 900, i = items.map((_, i) => i).sort((a, b) => Math.abs(a - c) - Math.abs(b - c)).find(i => runs[i] === undefined && (all || Math.abs(i - c) <= 1)); if (i != null && F.isConnected) { put(i); near(); } }, 120); };
  const play = () => { put(k()); here(backOf(items[k()].g.id)); runs.forEach((run, i) => run?.(i === k())); near(); }, count = () => onCount(k() + 1, items.length);
  const i0 = items.findIndex(x => x.g.id === at); if (i0 > 0) F.children[i0].scrollIntoView({ block: 'start' });
  F.addEventListener('scroll', () => { count(); put(k()); clearTimeout(settle); settle = setTimeout(play, 160); }, { passive: true }); count(); play();
  return () => { clearTimeout(settle); clearTimeout(later); runs.forEach(run => run?.(false)); };
}
