/**
 * Le tronc : les positions que tu rencontres vraiment, une fiche par position.
 * Construit par scripts/trunk/build.mjs à partir du cours, de la base Lichess (blitz et rapide, 1800-2000) et de Stockfish.
 */
import data from '../data/trunk.json';
import type { BranchState, Color, PosState } from './types';
import { posDue, schedulePos, type PosResult } from './schedule';

export interface TrunkCard {
  id: string; side: Color; fen: string;
  /** Ton coup, celui du cours. */
  uci: string; san: string;
  /** Part de tes parties avec cette couleur qui arrive à la position (0 à 1). */
  p: number;
  /** L'idée du coup, en une phrase. */
  idea: string;
  /** Coups que le moteur juge aussi bons : ils ne comptent pas comme une faute. */
  ok: string[];
  /** Ce que jouent ensuite les adversaires, en pourcentage des parties. */
  reps: { uci: string; san: string; p: number }[];
  /** D'où vient la fiche : la variante du cours et le demi-coup. */
  line: string; k: number;
  /** Le cours (l'ouverture) où la fiche est rangée. */
  sys: string;
  /** Le dernier coup adverse, et le nombre de demi-coups joués avant la position. */
  last: string; ply: number;
}

/** Seuil du tronc : une position compte si elle arrive dans au moins 0,5 % de tes parties avec cette couleur. */
export const TRUNK_MIN = 0.005;
const ALL = (data as { cards: TrunkCard[] }).cards;
/** Les fiches du tronc, de la plus fréquente à la plus rare. */
export const trunk = (min = TRUNK_MIN): TrunkCard[] => ALL.filter(c => c.p >= min);
/** Les fiches d'un cours. */
export const trunkOf = (sys: string, min = TRUNK_MIN): TrunkCard[] => trunk(min).filter(c => c.sys === sys);
/** Un coup joué dans la position de la fiche compte-t-il comme bon ? */
export const trunkOk = (c: TrunkCard, uci: string): boolean => uci === c.uci || c.ok.includes(uci);

/* ---------- la révision, position par position ---------- */

/** Nombre de positions d'une séance : environ cinq minutes. */
export const SESSION_SIZE = 8;
/** Au plus tant de positions jamais vues par séance, pour que la séance reste faisable. */
export const SESSION_NEW = 4;
const DAY = 86400000;

/**
 * L'état d'une fiche. Tant qu'elle n'a jamais été jouée en séance, on reprend ce que tu sais déjà :
 * une variante du cours réussie au moins une fois valide les positions du tronc qu'elle traverse.
 */
export function cardState(c: TrunkCard, own: Record<string, PosState> | undefined, lines: Record<string, BranchState | undefined>): PosState | undefined {
  const s = own?.[c.id]; if (s) return s;
  const l = lines[c.line]; if (!l || !l.clean) return undefined;
  return { reps: 1, ivl: Math.max(3, Math.round(l.ivl || 3)), ease: l.ease || 2.3, lapses: 0, last: l.last, due: l.due || l.last + 3 * DAY, done: true };
}
/** Une position est sue quand son dernier passage est réussi (l'intervalle repart à un jour après une faute). */
export const cardKnown = (s: PosState | undefined) => !!s && !!s.reps && (s.ivl ?? 0) >= 3;
export type CardStatus = 'new' | 'known' | 'due';
export const cardStatus = (s: PosState | undefined, now = Date.now()): CardStatus => (!s || !s.reps ? 'new' : cardKnown(s) && !posDue(s, now) ? 'known' : 'due');

/**
 * La séance du jour : d'abord les positions à revoir (les plus fréquentes et les plus ratées en tête),
 * puis quelques positions jamais vues, de la plus fréquente à la plus rare. Elle a toujours la même taille :
 * ce qui déborde attend demain.
 */
export function sessionQueue(cards: TrunkCard[], stateOf: (c: TrunkCard) => PosState | undefined, now = Date.now(), size = SESSION_SIZE, maxNew = SESSION_NEW): TrunkCard[] {
  const due: TrunkCard[] = [], fresh: TrunkCard[] = [];
  for (const c of cards) { const s = stateOf(c); if (!s || !s.reps) fresh.push(c); else if (posDue(s, now)) due.push(c); }
  const weight = (c: TrunkCard) => c.p * (1 + (stateOf(c)?.lapses || 0));
  due.sort((a, b) => weight(b) - weight(a)); fresh.sort((a, b) => b.p - a.p);
  const nNew = Math.min(fresh.length, Math.max(maxNew, size - due.length)), nDue = Math.min(due.length, size - Math.min(nNew, maxNew));
  return [...due.slice(0, nDue), ...fresh.slice(0, size - nDue)].slice(0, size);
}
/** Le résultat d'un passage : `good` du premier coup, `fail` sinon. */
export const reviewCard = (prev: PosState | undefined, ok: boolean, now = Date.now()): PosState => schedulePos(prev, (ok ? 'good' : 'fail') as PosResult, undefined, now);
/** Où tu en es : positions sues, positions à revoir aujourd'hui, positions qui reviendront d'ici demain soir. */
export function trunkCount(cards: TrunkCard[], stateOf: (c: TrunkCard) => PosState | undefined, now = Date.now()): { total: number; known: number; due: number; fresh: number; tomorrow: number } {
  let known = 0, due = 0, fresh = 0, tomorrow = 0;
  for (const c of cards) { const s = stateOf(c); if (!s || !s.reps) { fresh++; continue; } if (cardKnown(s)) known++; if (posDue(s, now)) due++; else if ((s.due ?? 0) <= now + DAY) tomorrow++; }
  return { total: cards.length, known, due, fresh, tomorrow };
}
