/**
 * À qui le tour : ce que le Némésis propose, pour que ce ne soit pas toujours la même ouverture. Ciblé, c'est une file : ce que je viens de jouer, ou de
 * passer, retourne au bout. Au hasard, c'est un sac : chaque ouverture en sort une fois avant qu'une autre ne revienne. Logique pure.
 */
import type { BotRec } from './torpille';

/** Le tour en cours : quand j'ai commencé ou passé chaque ouverture, et celles déjà sorties du sac. Une partie quittée compte dès mon premier coup. */
export interface Tour { vu: Record<string, number>; sac: string[] }
export const emptyTour = (): Tour => ({ vu: {}, sac: [] });
/** La dernière fois qu'une ouverture a eu son tour, sur ce téléphone ou dans mes résultats. */
export const lastTurn = (key: string, t: Tour, recs: BotRec[] = []): number => recs.reduce((a, r) => (r.key === key && r.t > a ? r.t : a), t.vu[key] ?? 0);
/** La file : celles qui attendent depuis le plus longtemps d'abord ; à égalité, l'ordre donné, la plus utile devant. */
export const queue = <T extends { key: string }>(L: T[], t: Tour, recs: BotRec[] = []): T[] => L.map((x, i) => ({ x, i, t: lastTurn(x.key, t, recs) })).sort((a, b) => a.t - b.t || a.i - b.i).map(o => o.x);
/** Un tirage dans le sac, plus souvent celles qu'on me joue souvent. Le sac vide se remplit, sans redonner tout de suite la dernière sortie. */
export function draw<T extends { key: string }>(L: T[], weight: (x: T) => number, t: Tour, rnd: number): T | undefined {
  const left = L.filter(x => !t.sac.includes(x.key)), last = t.sac[t.sac.length - 1], again = L.filter(x => x.key !== last), R = left.length ? left : again.length ? again : L;
  let r = rnd * R.reduce((a, x) => a + weight(x), 0); for (const x of R) if ((r -= weight(x)) < 0) return x; return R[R.length - 1];
}
/** Une partie est commencée : son ouverture passe au bout de la file ; tirée au hasard, elle sort du sac. `all` : toutes celles du sac. */
export function played(t: Tour, key: string, now: number, all?: string[]): Tour {
  const full = all && all.every(k => t.sac.includes(k)); return { vu: { ...t.vu, [key]: now }, sac: all ? [...(full ? [] : t.sac.filter(k => k !== key)), key] : t.sac };
}
