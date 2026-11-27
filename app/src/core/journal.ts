/**
 * Le journal d'entraînement et les cartes de révision.
 * Chaque coup à trouver (dans un cours, une faute, une partie Arena) laisse une ligne dans le journal. On n'y fait qu'ajouter.
 * Une carte = une position où tu dois connaître un coup, quelle que soit la variante ou l'exercice qui la pose :
 * les cartes se recalculent entièrement à partir du journal (FSRS), elles ne sont stockées nulle part.
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card as FCard } from 'ts-fsrs';
import { Chess, fenKey, tryMove, uciToObj } from './chess';
import type { BranchState, Color, PosState, RepMove } from './types';

export type EvSrc = 'cours' | 'faute' | 'arena' | 'import';
/** `r` : 0 raté, 1 trouvé avec aide ou après un essai, 2 trouvé du premier coup. `s` : déjà envoyé au serveur. */
export interface Ev { id: string; t: number; k: string; uci: string; r: 0 | 1 | 2; src: EvSrc; ref: string; ivl?: number; s?: 1 }
export interface Card { k: string; moves: string[]; srcs: EvSrc[]; reps: number; lapses: number; last: number; due: number; stab: number; diff: number }

const DAY = 864e5;
export const RETENTION = 0.9;
const F = fsrs(generatorParameters({ request_retention: RETENTION, enable_fuzz: false, enable_short_term: false }));
const RATE = [Rating.Again, Rating.Hard, Rating.Good] as const;

export const evId = (t = Date.now()) => t.toString(36) + Math.random().toString(36).slice(2, 10);
const isMine = (ply: number, side: Color) => (ply % 2 === 0) === (side === 'w');

/** Les positions d'une variante où c'est à toi de jouer : demi-coup → position et coup attendu. */
export function linePositions(moves: RepMove[], side: Color): { ply: number; k: string; uci: string }[] {
  const g = new Chess(), out: { ply: number; k: string; uci: string }[] = [];
  moves.forEach((m, i) => { if (isMine(i, side)) out.push({ ply: i, k: fenKey(g.fen()), uci: m.uci }); tryMove(g, uciToObj(m.uci)); });
  return out;
}
/** Un passage de mémoire sur une variante : une ligne par coup réellement cherché (`steps[ply]` renseigné, à partir de `from`). */
export function lineEvents(ref: string, moves: RepMove[], side: Color, steps: (string | undefined)[], from = 0, t = Date.now()): Ev[] {
  return linePositions(moves, side).filter(p => p.ply >= from && steps[p.ply]).map(p => ({ id: evId(t), t, k: p.k, uci: p.uci, r: steps[p.ply] === 'ok' ? 2 : 0, src: 'cours' as const, ref }));
}
/** Reprise de l'ancienne progression, une seule fois : chaque variante déjà travaillée donne une ligne par position, avec son intervalle. */
export function seedFromBranch(ref: string, moves: RepMove[], side: Color, s: BranchState): Ev[] {
  if (!s || !s.runs) return [];
  return linePositions(moves, side).map(p => ({ id: `imp:${ref}:${p.ply}`, t: s.last || 0, k: p.k, uci: p.uci, r: s.clean >= 1 ? 2 as const : 0 as const, src: 'import' as const, ref, ivl: s.ivl || 0 }));
}
export function seedFromFault(ref: string, fen: string, uci: string, s: PosState): Ev[] {
  if (!s || !s.reps) return [];
  return [{ id: `imp:${ref}`, t: s.last || 0, k: fenKey(fen), uci, r: s.done ? 2 : 0, src: 'import', ref, ivl: s.done ? s.ivl || 0 : 0 }];
}

/** Rejoue le journal dans l'ordre et rend l'état de chaque carte. */
export function foldCards(events: Ev[]): Map<string, Card> {
  const fc = new Map<string, FCard>(), meta = new Map<string, { moves: Set<string>; srcs: Set<EvSrc> }>();
  // une ligne reçue deux fois (deux appareils, un envoi repris) ne compte qu'une fois
  const sorted = [...new Map(events.map(e => [e.id, e])).values()].sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const fresh = (t: number): FCard => createEmptyCard(new Date(t)) as FCard;
  for (const e of sorted) {
    const m = meta.get(e.k) ?? meta.set(e.k, { moves: new Set(), srcs: new Set() }).get(e.k)!; m.moves.add(e.uci); m.srcs.add(e.src);
    const c = fc.get(e.k);
    if (e.src !== 'import') { fc.set(e.k, F.next(c ?? fresh(e.t), new Date(e.t), RATE[e.r]).card); continue; }
    // l'ancienne progression ne notait pas chaque coup : on reprend son intervalle comme stabilité, la plus longue si plusieurs variantes passent ici
    const stab = Math.max(e.ivl || 0, 0.5, c?.stability ?? 0), last = Math.max(e.t, c?.last_review ? +c.last_review : 0), base = c ?? fresh(e.t);
    fc.set(e.k, { ...base, state: State.Review, stability: stab, difficulty: base.difficulty || 5, reps: Math.max(1, base.reps), lapses: base.lapses + (e.r === 0 && !c ? 1 : 0),
      last_review: new Date(last), due: new Date(last + stab * DAY), scheduled_days: Math.round(stab), elapsed_days: 0 });
  }
  const out = new Map<string, Card>();
  for (const [k, c] of fc) { const m = meta.get(k)!; out.set(k, { k, moves: [...m.moves], srcs: [...m.srcs], reps: c.reps, lapses: c.lapses, last: c.last_review ? +c.last_review : 0, due: +c.due, stab: c.stability, diff: c.difficulty }); }
  return out;
}
export const dueCards = (cards: Map<string, Card>, now = Date.now()) => [...cards.values()].filter(c => c.due <= now).sort((a, b) => a.due - b.due);
