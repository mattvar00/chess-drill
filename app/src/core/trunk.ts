/**
 * Le tronc : les positions que tu rencontres vraiment, une fiche par position.
 * Construit par scripts/trunk/build.mjs à partir du cours, de la base Lichess (blitz et rapide, 1800-2000) et de Stockfish.
 */
import data from '../data/trunk.json';
import type { Color } from './types';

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
