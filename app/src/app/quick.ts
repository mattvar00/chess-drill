/**
 * L'analyse tout de suite, sur l'appareil : tes dernières parties passent au moteur dès qu'elles arrivent, en une à
 * quelques secondes chacune. L'analyse de la nuit, plus profonde, les remplace ensuite.
 * Une première passe rapide sur toute la partie, puis les moments qui comptent sont recalculés plus à fond.
 */
import { Chess } from '../core/chess';
import { rateGame, replay, type RawEval } from '../core/analysis';
import { lastDay, momentOf } from '../core/debrief';
import type { Game } from '../core/types';
import { winPct } from '../core/winpct';
import { Engine } from '../engine/stockfish';
import { pullChessCom } from './api';
import { addFaults, addGames, store } from './store';

const DEPTH = 13, TIME = 200, DEEP = 17, DEEP_TIME = 500;
/** Une baisse vue à la première passe mérite une vérification à partir de ce nombre de points ; au plus tant de coups par partie. */
const DOUBT = 6, CHECKS = 5;
/** Où le moteur sert déjà à jouer : l'analyse attend son tour. */
const BUSY = /^#\/(arena|jouer|film|conclure|finales?\/|explorer)/;
export const DEBRIEF = 'cd:debrief';
const tell = () => window.dispatchEvent(new Event(DEBRIEF));
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

function terminal(fen: string): RawEval | null {
  const c = new Chess(fen); if (!c.isGameOver()) return null;
  return c.isCheckmate() ? { cp: null, mate: c.turn() === 'w' ? -1 : 1, best: null, pv: [], end: true } : { cp: 0, mate: null, best: null, pv: [], end: true };
}
const withWp = (g: Game, ev: RawEval[], depth: number) => { const r = rateGame(g, ev, depth);
  return { r, game: { ...g, ev: r.ev, st: r.st, cls: r.cls, wp: r.ev.map(e => Math.round(winPct(e.c, e.m))) } as Game }; };

async function analyseOne(g: Game, E: Engine): Promise<void> {
  const { fens } = replay(g.sans), ev: RawEval[] = [];
  for (const fen of fens) ev.push(terminal(fen) ?? await E.eval(fen, DEPTH, TIME));
  // les positions autour du moment retenu et de chaque coup douteux, revues plus à fond : c'est elles qu'on t'explique
  const at = new Set<number>(), m = momentOf(withWp(g, ev, DEPTH).game), w = ev.map(e => winPct(e.cp, e.mate) * (g.color === 'w' ? 1 : -1));
  const drops = g.sans.map((_, i) => ({ i, d: (w[i] ?? 0) - (w[i + 1] ?? 0) })).filter(x => (x.i % 2 === 0) === (g.color === 'w') && x.d >= DOUBT).sort((a, b) => b.d - a.d).slice(0, CHECKS);
  for (const p of [...(m ? [m.ply] : []), ...drops.map(x => x.i)]) { at.add(p); at.add(p + 1); }
  for (const i of at) if (!ev[i].end) ev[i] = await E.eval(fens[i], DEEP, DEEP_TIME);
  const { r, game } = withWp(g, ev, DEPTH);
  // les coups aussi bons que le meilleur : le film et l'exercice les acceptent
  for (const f of r.faults) { const me = (x: { cp: number | null; mate: number | null }) => { const w = winPct(x.cp, x.mate); return f.side === 'w' ? w : 100 - w; }, L = (await E.eval(f.fen, DEEP, DEEP_TIME, 6)).lines ?? [], top = Math.max(...L.map(me));
    if (L.length) f.good = L.filter(l => top - me(l) <= 5 && l.pv[0] !== f.played.uci).map(l => l.pv[0]); }
  // la partie a pu arriver entre-temps avec l'analyse de la nuit : elle gagne
  if (store.games.find(x => x.id === g.id)?.st) return;
  await addGames([game]); await addFaults(r.faults);
}

let running = false; export const failed = { engine: false };
/** Les parties de ta dernière journée qui attendent le moteur. */
export const waiting = () => lastDay(store.games, store.state.ignored).filter(g => !g.st && g.sans.length >= 2);
/** Un moteur qui prend les parties une à une, la plus récente d'abord. `taken` : celles qu'un autre moteur a déjà prises. */
async function lane(taken: Set<string>): Promise<void> {
  let E: Engine | null = null;
  try {
    for (;;) {
      const g = waiting().find(x => !taken.has(x.id)); if (!g) return;
      if (BUSY.test(location.hash) || document.hidden) { E?.kill(); E = null; await wait(1500); continue; }
      if (!E || E.dead) { E = new Engine(1); try { await E.ready; failed.engine = false; } catch { failed.engine = true; tell(); return; } continue; }
      taken.add(g.id);
      try { await analyseOne(g, E); } catch { E.kill(); E = null; }   // cette partie attendra la nuit
      tell();
    }
  } finally { E?.kill(); }
}
/** Analyse ce qui attend. Deux parties à la fois sur un appareil qui a de la marge. Sans effet si c'est déjà en cours. */
export async function analyseWaiting(): Promise<void> {
  if (running || !waiting().length) return; running = true; const taken = new Set<string>();
  try { await Promise.all(Array.from({ length: (navigator.hardwareConcurrency || 2) >= 6 ? 2 : 1 }, () => lane(taken))); } finally { running = false; }
}

const PULLED = 'cd_pulled', EVERY = 5 * 60 * 1000;
/** Va chercher tes nouvelles parties sur Chess.com (au plus toutes les 5 minutes), puis les analyse. */
export async function refreshGames(force = false): Promise<number> {
  let n = 0;
  if (navigator.onLine !== false && (force || Date.now() - +(localStorage.getItem(PULLED) || 0) > EVERY)) {
    localStorage.setItem(PULLED, String(Date.now())); n = await pullChessCom(); if (n > 0) tell(); }
  void analyseWaiting(); return n;
}
