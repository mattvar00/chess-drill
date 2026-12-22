/**
 * Ce que tes parties disent de tes ouvertures. Mesuré en décembre 2026 sur 471 rapides : 338 grosses erreurs avant le 12e coup, dont 23
 * seulement dans une position de tes lignes ; les autres viennent 3 à 7 coups après. Et ton score par ouverture change au hasard
 * d'une moitié des parties à l'autre, alors que tes chances au 12e coup se répètent (0,70). Logique pure.
 */
import { Chess, fenKey } from './chess';
import type { Fault } from './analysis';
import { myWp } from './stats';
import { priorityFaults, type PosStates } from './wood';
import type { Game } from './types';

/** L'ouverture, ici : tes 14 premiers coups. */
export const EARLY = 28;
/** Le moment où on regarde ce que l'ouverture a donné : après 12 coups chacun. */
export const OUT = 24;
export const isEarly = (f: Pick<Fault, 'ply'>) => f.ply < EARLY;
/** Dans `state.fault`, à part du même coup rejoué depuis la revue. */
export const earlyKey = (id: string) => 'ouv:' + id;
/** Une question d'ouverture : une faute précoce où tout ne convient pas (cinq bons coups ou plus, il n'y a rien à trouver). */
export const isAsk = (f: Fault) => isEarly(f) && (f.good == null || f.good.length <= 4);
/** Le coup joué convient-il ? Le meilleur, ou un aussi bon. */
export const fits = (f: Fault, uci: string) => uci === f.best.uci || !!f.good?.includes(uci);

const states = (l: Fault[], st: PosStates): PosStates => Object.fromEntries(l.map(f => [f.id, st[earlyKey(f.id)]]));
/** Une séance : les plus utiles d'abord, en changeant d'ouverture à chaque position quand c'est possible (on les distingue mieux mélangées). */
export function earlySet(faults: Fault[], st: PosStates, opening: (f: Fault) => string | null, n = 5, now = Date.now()): Fault[] {
  const all = faults.filter(isAsk), s = states(all, st), open = all.filter(f => !s[f.id]?.due || s[f.id]!.due! <= now), left = priorityFaults(open.length ? open : all, s, all.length, now), out: Fault[] = [];
  while (left.length && out.length < n) { const seen = new Map<string, number>(); for (const f of out) seen.set(opening(f) ?? '', (seen.get(opening(f) ?? '') ?? 0) + 1);
    const low = Math.min(...left.map(f => seen.get(opening(f) ?? '') ?? 0)), k = left.findIndex(f => (seen.get(opening(f) ?? '') ?? 0) === low); out.push(...left.splice(k, 1)); }
  return out;
}
export const earlyLeft = (faults: Fault[], st: PosStates) => faults.filter(f => isAsk(f) && !st[earlyKey(f.id)]?.reps).length;

/** Tes chances moyennes, demi-coup par demi-coup, sur les douze premiers coups. */
export function meanCurve(games: Game[]): number[] | null {
  const W = games.map(myWp).filter((w): w is number[] => !!w && w.length > 8); if (!W.length) return null;
  return Array.from({ length: OUT + 1 }, (_, i) => W.reduce((a, w) => a + w[Math.min(i, w.length - 1)], 0) / W.length);
}
/** À quoi ressemble l'ouverture dans tes parties : la position la plus avancée que tu as retrouvée assez souvent. */
export function usualFen(games: Game[]): string | null {
  const G = games.slice(0, 80), need = Math.max(2, Math.ceil(G.length / 6)); if (!G.length) return null; let best: string | null = null;
  const at = G.map(g => { const c = new Chess(), out: string[] = []; for (const m of g.sans.slice(0, 16)) { try { c.move(m); } catch { break; } out.push(c.fen()); } return out; });
  for (let i = 1; i < 16; i++) { const n = new Map<string, [number, string]>(); for (const l of at) if (l[i]) { const k = fenKey(l[i]), x = n.get(k); n.set(k, [(x?.[0] ?? 0) + 1, l[i]]); }
    const top = [...n.values()].sort((a, b) => b[0] - a[0])[0]; if (!top || top[0] < need) break; best = top[1]; }
  return best;
}
/** Le demi-coup où tes fautes d'ouverture tombent le plus souvent (la médiane), ou null s'il y en a trop peu. */
export function usualSlip(faults: Fault[]): number | null { const p = faults.filter(isEarly).map(f => f.ply).sort((a, b) => a - b); return p.length >= 3 ? p[Math.floor(p.length / 2)] : null; }
