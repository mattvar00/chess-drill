/**
 * Ce qu'on lit directement dans la courbe des chances (wp) d'une partie. La comparaison avec tes adversaires est dans versus.ts.
 */
import type { Game } from './types';

/** Chances de ton point de vue, avant chaque coup (null si la partie n'est pas analysée). */
export const myWp = (g: Game): number[] | null => (g.wp?.length ? g.wp.map(w => (g.color === 'w' ? w : 100 - w)) : null);

/** Le coup qui t'a coûté le plus cher dans une partie analysée (au moins 10 points de chances), ou null. */
export function keyMoment(g: Game): { ply: number; san: string; before: number; after: number } | null {
  const w = myWp(g); if (!w) return null; let best: { ply: number; loss: number } | null = null;
  for (let i = g.color === 'w' ? 0 : 1; i + 1 < w.length && i < g.sans.length; i += 2) { const loss = w[i] - w[i + 1]; if (loss >= 10 && (!best || loss > best.loss)) best = { ply: i, loss }; }
  return best ? { ply: best.ply, san: g.sans[best.ply], before: Math.round(w[best.ply]), after: Math.round(w[best.ply + 1]) } : null;
}

/** Nombre de parties et de victoires pour chacun des `days` derniers jours (le dernier est aujourd'hui). */
export function byDay(list: Game[], days = 28, now = Date.now()): { n: number; w: number }[] {
  const out = Array.from({ length: days }, () => ({ n: 0, w: 0 })), start = new Date(now); start.setHours(0, 0, 0, 0);
  for (const g of list) { const d = new Date(g.t * 1000); d.setHours(0, 0, 0, 0); const k = days - 1 - Math.round((start.getTime() - d.getTime()) / 864e5); if (k >= 0 && k < days) { out[k].n++; if (g.res === 'W') out[k].w++; } }
  return out;
}
