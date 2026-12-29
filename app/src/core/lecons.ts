/** Les leçons de Progrès, côté données : leur forme, l'ordre des écrans, et le bilan des ouvertures (les parties d'avant, plus les nouvelles). */
import bilan from '../data/bilan.json';
import type { Game } from './types';

/** `h` : les coups qui mènent à la position ; `g` : la partie d'où ils viennent (date, points, adversaire, identifiant) ; `m` : la suite ; `k` : ce qui coince ou le bon plan ; `q` : les coups acceptés quand c'est à moi. */
export interface Step { h?: string; g?: [string, number, string, string]; m?: string; a?: [string, 'ok' | 'ko' | 'wa'][]; c?: string[]; k?: 'ok' | 'ko'; t: string; q?: string[]; /** Les fautes racontées : demi-coup → signe, chances perdues. */ e?: Record<string, [string, number]>; /** Le récit : après tel demi-coup, telle phrase. */ r?: Record<string, string> }
export interface Idea { h: string; i: string; n: string; r: string; /** Pourquoi cette règle, quand elle ne le dit pas elle-même. */ w?: string; s: Step[]; p: [string, number, string, string, Record<string, [string, number]>?][] }
export interface Lesson { t: string; i: Idea[]; b: string[] }
export const BILAN = bilan as unknown as { jusqua: string; parties: Record<string, number[]>; elo: [string, number][]; lecons: Record<string, [string[]]> };
export const UNTIL = Date.parse(BILAN.jusqua + 'Z') / 1000 + 60;
/** Parties, gains, nulles, défaites et Elo gagné par ouverture : les parties d'avant, comptées une fois, plus toutes les nouvelles. */
export function openingTally(games: Game[], keyOf: (g: Game) => string): Map<string, number[]> {
  const m = new Map(Object.entries(BILAN.parties).map(([k, v]) => [k, [...v]])); let last = BILAN.elo[BILAN.elo.length - 1]?.[1] ?? 0;
  for (const g of games.filter(g => g.tc === 'rapid' && g.t > UNTIL).sort((a, b) => a.t - b.t)) { const k = keyOf(g), r = m.get(k) ?? m.set(k, [0, 0, 0, 0, 0]).get(k)!;
    r[0]++; r[g.res === 'W' ? 1 : g.res === 'D' ? 2 : 3]++; if (g.myElo) { if (last) r[4] += g.myElo - last; last = g.myElo; } }
  return m;
}
export type Screen = { k: 'une' | 'fin' } | { k: 'idee' | 'regle'; i: number } | { k: 'pas'; i: number; j: number };
/** Les écrans d'une leçon, dans l'ordre. */
export const screens = (L: Lesson): Screen[] => [{ k: 'une' }, ...L.i.flatMap((x, i) => [{ k: 'idee', i } as Screen, ...x.s.map((_, j) => ({ k: 'pas', i, j }) as Screen), { k: 'regle', i } as Screen]), { k: 'fin' }];
