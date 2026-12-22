/** Le débrief de ta dernière journée : une carte pour la journée, puis une carte par partie, sur son moment. */
import { buildFault, replay } from '../core/analysis';
import { dayFacts, dayWords, lostEarly, momentOf, playDays, range, WON, type Moment } from '../core/debrief';
import { commentMove, reviewGame } from '../core/review';
import type { Game } from '../core/types';
import { Chess, tryMove, uciToObj, type Move } from '../core/chess';
import { myWp } from '../core/stats';
import { arrowsSvg, miniFen } from '../ui/board';
import { esc, icon } from '../ui/dom';
import { fullGame } from './api';
import { gameUrl } from './games';
import { playInline } from './film';
import { DEBRIEF, failed, waiting } from './quick';
import { store } from './store';

const RES: Record<string, string> = { W: 'Victoire', D: 'Nulle', L: 'Défaite' };
/** Pourquoi la partie a tourné, en quelques mots (d'après core/analysis.ts, faultTheme). */
const WHY: Record<string, string> = { 'Pièce en prise oubliée': 'Une pièce en prise oubliée', 'Pièce déposée en prise': 'Une pièce posée en prise', 'Pièce mise en prise': 'Une pièce laissée en prise',
  'Pièce à prendre': 'Une pièce à prendre, pas vue', 'Capture gagnante ratée': 'Une prise gagnante, pas vue', 'Échec gagnant raté': 'Un échec gagnant, pas vu', 'Échec adverse ignoré': 'Un échec adverse, pas vu',
  'Pion perdu': 'Un pion donné', 'Menace ignorée': 'Une menace, pas vue', 'Mat adverse ignoré': 'Un mat, pas vu', 'Mat raté': 'Un mat à jouer, pas vu', 'Tactique ratée': 'Une tactique, pas vue', 'Mauvaise reprise': 'La mauvaise reprise' };
export const playedDays = () => playDays(store.games, store.state.ignored);
const when = (t: number) => { const d = new Date(t * 1000), a = new Date(d), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); const k = Math.round((b.getTime() - a.getTime()) / 864e5);
  return k <= 0 ? "Aujourd'hui" : k === 1 ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()); };

/** La faute déjà enregistrée pour ce coup : elle suffit à l'expliquer quand les évaluations de la partie ne sont pas sur l'appareil. */
const faultAt = (g: Game, ply: number) => store.faults.find(f => f.id === `${g.id}:${ply}`);
/** La partie en une courbe : tes chances du début à la fin, vert au-dessus de l'égalité, rouge en dessous, un point sur le moment clé. */
function curve(g: Game, m: Moment | null, cls = ''): string {
  const w = myWp(g); if (!w) return '<span class="cv off"></span>';
  const n = Math.max(1, w.length - 1), y = (v: number) => (4 + (100 - v) * .92).toFixed(1), pts = w.map((v, i) => `${(100 * i / n).toFixed(1)},${y(v)}`), k = m ? m.ply + 1 : -1;
  return `<span class="cv ${cls}"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="cv-a" d="M0,50 L${pts.join(' L')} L100,50 Z"/><path class="cv-l" vector-effect="non-scaling-stroke" d="M${pts.join(' L')}"/></svg>${k > 0 ? `<i style="left:${(100 * k / n).toFixed(1)}%;top:${y(w[k])}%"></i>` : ''}</span>`;
}
/** Les deux couleurs de toutes les courbes, posées une fois par écran. */
const CURVE_INK = `<svg class="cv-ink" aria-hidden="true"><defs>${[['cvl', 1], ['cva', .3]].map(([id, o]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset=".5" stop-color="var(--ok)" stop-opacity="${o}"/><stop offset=".5" stop-color="var(--bad)" stop-opacity="${o}"/></linearGradient>`).join('')}</defs></svg>`;

/** La scène d'un moment : la position, le coup joué, la réponse qui le punit, et le bon coup. */
export interface Scene { fens: [string, string, string]; played: Move; reply: Move | null; best: Move | null }
export function sceneOf(g: Game, m: Moment, fen: string): Scene {
  const uci = (f: string, u?: string | null): [Move | null, string] => { if (!u) return [null, f]; const c = new Chess(f), x = tryMove(c, uciToObj(u)); return [x, c.fen()]; };
  const c = new Chess(fen), played = c.move(g.sans[m.ply]), [reply, f2] = uci(c.fen(), g.ev?.[m.ply + 1]?.b ?? undefined), [best] = uci(fen, g.ev?.[m.ply]?.b ?? faultAt(g, m.ply)?.best.uci);
  return { fens: [fen, c.fen(), f2], played, reply, best: best && best.san !== played.san ? best : null };
}
type Step = 'played' | 'reply' | 'best';
const arrow = (x: Move, cls: string) => ({ from: x.from, to: x.to, cls });
const still = matchMedia('(prefers-reduced-motion:reduce)');
/** Montre une étape de la scène. `slide` : la pièce glisse jusqu'à sa case avant que la position change. */
async function show(card: HTMLElement, g: Game, S: Scene, step: Step, slide: boolean): Promise<void> {
  const box = card.querySelector<HTMLElement>('.mwrap'); if (!box) return;
  const run = String(Math.random()); box.dataset.run = run;
  card.querySelectorAll<HTMLElement>('[data-step]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.step === step)));
  const mv = step === 'played' ? S.played : step === 'reply' ? S.reply! : S.best!, from = step === 'reply' ? S.fens[1] : S.fens[0], to = step === 'played' ? S.fens[1] : step === 'reply' ? S.fens[2] : S.fens[0];
  const draw = (fen: string, a: ReturnType<typeof arrow>[]) => { box.innerHTML = miniFen(fen, g.color) + arrowsSvg(g.color, a); };
  if (slide && step !== 'best' && !still.matches) {
    draw(from, []); const at = (q: string) => { const f = q.charCodeAt(0) - 97, r = +q[1] - 1; return g.color === 'w' ? [f, 7 - r] : [7 - f, r]; }, [x1, y1] = at(mv.from), [x2, y2] = at(mv.to);
    const cell = box.querySelectorAll<HTMLElement>('.mini>i')[y1 * 8 + x1], img = cell?.querySelector('img'); if (cell) cell.style.zIndex = '2';
    try { await img?.animate([{ transform: 'none' }, { transform: `translate(${(x2 - x1) * 100}%,${(y2 - y1) * 100}%)` }], { duration: 420, easing: 'cubic-bezier(.3,.7,.2,1)', fill: 'forwards' }).finished; } catch { return; }
    if (box.dataset.run !== run) return;
  }
  draw(to, [arrow(mv, step === 'best' ? 'best' : step === 'reply' && g.res === 'W' ? 'best' : 'bad')]);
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
function gameCard(g: Game, back: string): string {
  const kick = `<p class="fkick"><span class="res res-${g.res}">${RES[g.res]}</span><span class="dbo">${esc(g.opp)} <span class="dim">${g.oppElo || ''}</span></span>${g.st?.acc != null ? `<span class="dba" title="Ta précision">${g.st.acc} %</span>` : ''}</p>`;
  const { fens, moves } = replay(g.sans);
  if (!g.st) return `${kick}<div class="fboard"><span class="mwrap off">${miniFen(fens[Math.min(20, fens.length - 1)], g.color)}</span></div><div class="ftext"><h2>${failed.engine ? 'Pas encore analysée' : 'Analyse en cours'}</h2><p>${failed.engine ? "Le moteur ne démarre pas sur cet appareil. L'analyse de la nuit s'en chargera." : 'Le moteur lit la partie.'}</p></div>`;
  const m = momentOf(g), url = gameUrl(g.id, m ? m.ply + 1 : undefined, back), S = m ? sceneOf(g, m, fens[m.ply]) : null;
  const A = m && g.ev ? reviewGame({ ...g, ev: g.ev }) : null, r = A && m ? A.R[m.ply] : null;
  const say = r && A ? commentMove({ color: g.color, ev: g.ev! }, A, r, true).replace(/ ?Joué en \d+ s\.$/, '').replace(/ ?Il fallait .*$/, '') : '';   // le bon coup est montré par la scène, juste au-dessus
  const top = range(g)![0], was = g.res !== 'W' && top >= WON && (!m || m.before < WON) ? `Tu as été à ${Math.round(top)} %. ` : '';
  const step = (k: Step, label: string, x: Move | null) => x ? `<button type="button" class="stp ${k}${k === 'reply' && !m!.mine ? ' ok' : ''}" data-step="${k}" aria-pressed="false"><small>${label}</small><b>${esc(x.san)}</b></button>` : '';
  return `${kick}<div class="fboard"><span class="mwrap">${miniFen(m ? fens[m.ply] : fens[fens.length - 1], g.color)}</span></div>
    ${S ? `<div class="stps">${step('played', m!.mine ? 'Ton coup' : 'Son coup', S.played)}${step('reply', m!.mine ? 'Sa réponse' : 'Ta réponse', S.reply)}${step('best', 'Il fallait', S.best)}</div>` : ''}
    <div class="ftext dbt"><h2>${why(g, m, fens, moves)}</h2>${was || say ? `<p class="dbs">${was}${esc(say)}</p>` : ''}</div>
    <a class="cvr" href="${url}" aria-label="Revoir la partie">${curve(g, m, 'long')}<span class="cvr-t">${m ? `<b>${m.before} % ${icon('arrow')} ${m.after} %</b>` : ''}<small>${m?.mine && m.secs != null ? `en ${Math.round(m.secs)} s. ` : ''}Revoir ${icon('chev')}</small></span></a>`;
}
/** La dernière partie analysée de la journée, en film dans la carte (app/film.ts) ; la toucher l'ouvre en grand. */
function poster(day: Game[], j: number): string {
  const g = day.find(x => x.st && momentOf(x)); if (!g) return '';
  return `<a class="poster" href="#/film/${encodeURIComponent(g.id)}${j ? `?r=${encodeURIComponent('#/?j=' + j)}` : ''}" aria-label="Le film en grand : ${RES[g.res].toLowerCase()} contre ${esc(g.opp)}"><b class="po-h">${RES[g.res]} contre ${esc(g.opp)}</b><span class="fl-stage" data-film="${esc(g.id)}"></span></a>`;
}
/** La page d'accueil : une journée de parties. Le film de la dernière, les chiffres, ce qu'ils disent, chaque partie à toucher, puis quoi faire ensuite (`next`). */
export function dayPage(root: HTMLElement, j: number, next: string, tools: string): void {
  const days = playedDays(); j = Math.max(0, Math.min(days.length - 1, j)); const day = days[j];
  const f = dayFacts(day, store.games), left = j ? 0 : waiting().length, words = f.ready ? dayWords(f) : [], q = j ? `j=${j}&` : '';
  const nav = (k: number, ic: string, label: string, on: boolean) => on ? `<a class="hicon${ic === 'back' ? '' : ' nx'}" href="#/${k ? `?j=${k}` : ''}" aria-label="${label}">${icon(ic)}</a>` : '';
  const part = (n: number, one: string, many: string, c: string) => n ? `<span class="wdl-${c}" style="flex:${n}"><i></i><b>${n}</b> ${n > 1 ? many : one}</span>` : '', de = f.elo ? f.elo[1] - f.elo[0] : 0;
  root.innerHTML = `${CURVE_INK}<header class="pagehead dy-h"><h1>${when(day[0].t)}</h1><span class="dy-t">${nav(j + 1, 'back', 'Journée précédente', j + 1 < days.length)}${nav(j - 1, 'chev', 'Journée suivante', j > 0)}${tools}</span></header>
    <section class="dy">
      ${poster(day, j)}
      <p class="dy-w">${words[0] ?? `${day.length} partie${day.length > 1 ? 's' : ''}, le moteur les lit.`}</p>
      <div class="dy-b">${part(f.w, 'gagnée', 'gagnées', 'w')}${part(f.d, 'nulle', 'nulles', 'd')}${part(f.l, 'perdue', 'perdues', 'l')}</div>
      <div class="cvgrid">${day.map((g, i) => `<a class="cvt r-${g.res}" style="--i:${i}" href="#/debrief?${q}g=${encodeURIComponent(g.id)}" aria-label="${RES[g.res]} contre ${esc(g.opp)}${g.st?.acc != null ? `, ${g.st.acc} % de précision` : ', pas encore analysée'}">${curve(g, g.st ? momentOf(g) : null)}<span>${g.st?.acc ?? ''}</span></a>`).join('')}</div>
      <p class="dy-k">${left && !failed.engine ? `Analyse en cours : ${day.length - left} sur ${day.length}.` : 'Tes chances du début à la fin, et ta précision.'}${f.elo ? `<b>${de > 0 ? '+' : de < 0 ? '−' : ''}${Math.abs(de)} Elo, ${f.elo[1]}</b>` : ''}</p>
      ${words[1] ? `<p class="dy-w2">${words[1]}</p>` : ''}
    </section>
    ${next}
    <a class="quiet dy-all" href="#/progres?v=parties">Toutes tes parties</a>`;
  const fl = root.querySelector<HTMLElement>('[data-film]'); if (fl) playInline(fl, fl.dataset.film!);
}

/** Les cartes d'une journée, une par partie : on glisse de l'une à l'autre. */
export function viewDebrief(root: HTMLElement, j = 0, at: string | null = null, onCount?: (i: number, n: number) => void): () => void {
  const html = new Map<string, string>(); let day: Game[] = [], first = true, gone = false, played = '', turn = 0, settle: ReturnType<typeof setTimeout> | undefined;
  const feed = () => root.querySelector<HTMLElement>('#feed'), dayUrl = () => `#/debrief?${j ? `j=${j}&` : ''}g=`;
  const paint = () => {
    const next = playedDays()[j] ?? [], same = !first && next.length === day.length && next.every((g, i) => g.id === day[i].id); day = next;
    if (!day.length) { root.innerHTML = '<section class="empty"><p>Tes parties apparaîtront ici juste après les avoir jouées.</p></section>'; return; }
    if (!same) { const keep = first ? at : day[Math.round((feed()?.scrollTop ?? 0) / Math.max(1, feed()?.clientHeight ?? 1))]?.id;
      root.innerHTML = `${CURVE_INK}<div class="feed dbf" id="feed">${day.map(g => `<section class="fcard" data-k="${esc(g.id)}"></section>`).join('')}</div>`; html.clear();
      day.forEach((g, i) => put(g, i)); const k = day.findIndex(g => g.id === keep); if (k > 0) feed()!.children[k].scrollIntoView({ block: 'start' });
      const count = () => onCount?.(Math.min(day.length, Math.round(feed()!.scrollTop / Math.max(1, feed()!.clientHeight)) + 1), day.length); feed()!.addEventListener('scroll', () => { count(); clearTimeout(settle); settle = setTimeout(() => void play(), 160); }, { passive: true }); count(); first = false; void play(); return; }
    // seules les cartes qui ont changé sont redessinées : on peut lire pendant que l'analyse avance
    day.forEach((g, i) => put(g, i));
  };
  const put = (g: Game, i: number) => { const h = gameCard(g, dayUrl() + encodeURIComponent(g.id)); if (html.get(g.id) === h) return; html.set(g.id, h); feed()!.children[i].innerHTML = h; if (played === g.id) { played = ''; void play(); } };
  const scene = (card: Element | null | undefined) => { const g = day.find(x => x.id === (card as HTMLElement | null)?.dataset.k), m = g?.st ? momentOf(g) : null; return g && m ? { g, S: sceneOf(g, m, replay(g.sans).fens[m.ply]) } : null; };
  /** Joue la scène de la carte à l'écran, une fois : le coup, la réponse, puis le bon coup. Toucher une étape reprend la main. */
  async function play(): Promise<void> {
    const F = feed(); if (!F || gone) return; const card = F.children[Math.round(F.scrollTop / Math.max(1, F.clientHeight))] as HTMLElement | undefined, id = card?.dataset.k ?? '', X = scene(card);
    if (!card || !X || played === id) return; played = id; const mine = ++turn, live = () => !gone && turn === mine && card.isConnected, pause = (ms: number) => new Promise(r => setTimeout(r, ms));
    await pause(450); if (!live()) return; await show(card, X.g, X.S, 'played', true);
    if (X.S.reply) { await pause(750); if (!live()) return; await show(card, X.g, X.S, 'reply', true); }
    if (X.S.best) { await pause(1300); if (!live()) return; await show(card, X.g, X.S, 'best', false); }
  }
  const tap = (e: Event) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-step]'), card = b?.closest<HTMLElement>('.fcard'), X = scene(card); if (!b || !card || !X) return; turn++; void show(card, X.g, X.S, b.dataset.step as Step, true); };
  root.addEventListener('click', tap);
  window.addEventListener(DEBRIEF, paint); paint();
  // parties analysées la nuit : leurs évaluations se chargent une à une, pour l'explication complète
  void (async () => { for (const g of day) { if (gone) return; if (g.st && !g.ev?.length) { try { if ((await fullGame(g.id))?.ev?.length && !gone) paint(); } catch { return; } } } })();
  return () => { gone = true; clearTimeout(settle); root.removeEventListener('click', tap); window.removeEventListener(DEBRIEF, paint); };
}
