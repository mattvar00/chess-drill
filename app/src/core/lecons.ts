/** Les leçons de Progrès, côté données : leur forme, l'ordre des écrans, et le bilan des ouvertures (les parties d'avant, plus les nouvelles). */
import bilan from '../data/bilan.json';
import type { Game } from './types';

/** `h` : les coups qui mènent à la position ; `g` : la partie d'où ils viennent (date, points, adversaire, identifiant) ; `m` : la suite ; `k` : ce qui coince ou le bon plan ; `q` : les coups acceptés quand c'est à moi. */
export interface Step { h?: string; g?: [string, number, string, string]; m?: string; a?: [string, 'ok' | 'ko' | 'wa'][]; c?: string[]; k?: 'ok' | 'ko'; t: string; q?: string[]; /** Les fautes racontées : demi-coup → signe, chances perdues. */ e?: Record<string, [string, number]>; /** Le récit : après tel demi-coup, telle phrase. */ r?: Record<string, string> }
export interface Idea { h: string; i: string; n: string; r: string; /** Pourquoi cette règle, quand elle ne le dit pas elle-même. */ w?: string; s: Step[]; p: [string, number, string, string, Record<string, [string, number]>?][] }
export interface Lesson { t: string; i: Idea[]; b: string[]; /** Les phrases d'origine, quand un modèle les a redites (core/redire.ts). */ src?: string; /** Depuis quand mes parties comptent : la dernière erreur, ou la nuit où la leçon est née. */ since?: number; born?: number }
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

/** L'ouverture de chaque cours. Une partie sans cours compte dans « Autres ». */
export const OF: Record<string, string> = { A1: 'Semi-Slave|1', A2: 'Semi-Slave|1', A3: 'Vieille Benoni|1', A4: "Slave d'échange|1", A5: 'Semi-Slave|1', A6: 'Londres|1', A7: 'Londres|1', F1: 'Semi-Slave|1',
  B1: 'Sveshnikov|1', B2: 'Sveshnikov|1', B8: 'Sveshnikov|1', B9: 'Sveshnikov|1', Bn2: 'Sveshnikov|1', B5: 'Rossolimo|1', B6: 'Alapin|1', B7: 'Alapin|1', B10: 'Bowdler|1', B11: 'Fermée|1', B12: 'Smith-Morra|1', B13: 'Grand Prix|1',
  C1: 'Gambit Dame refusé|0', C2: 'Albin|0', C3: 'Slave|0', C4: 'Marshall|0', C5: 'Gambit Dame accepté|0', D1: 'Nimzo-Indienne|0', D2: 'Est-Indienne|0', D6: 'Est-Indienne|0', D3: 'Grünfeld|0', D4: 'Benoni et Benko|0', D5: 'Budapest|0',
  E1: 'Hollandaise|0', E4: 'Hollandaise|0', E2: 'Moderne et Pirc|0', E3: 'Englund et Owen|0', E5: 'Benoni ancienne|0' };
const NAME: Record<string, string> = { 'Autres|1': 'Anglaise, Réti…', 'Autres|0': 'Débuts rares', 'Marshall|0': 'Défense Marshall', 'Bowdler|1': 'Bowdler', 'Plan|0': 'Le plan oublié', 'Plan|1': 'Le plan oublié' };
export const nameOf = (k: string): string => k.includes(': ') ? nameOf(k.split(': ')[0] + k.slice(-2)) : NAME[k] ?? k.slice(0, -2);
export const keyOfSys = (sys: string | null, color: 'w' | 'b') => OF[sys ?? ''] ?? `Autres|${color === 'w' ? 0 : 1}`;
