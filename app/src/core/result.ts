/**
 * Le résultat d'une ouverture, sans se mentir. Le pourcentage de victoires est surtout du hasard : sur 20 parties, il bouge de ± 21 points.
 * On lit donc, dans l'ordre : la sortie (tes chances après 12 coups, presque trois fois plus stable), qui quitte la ligne, puis la suite
 * (ce que tu fais de la position), dite seulement quand l'écart dépasse le hasard. Et la preuve que ça sert : avant et après avoir appris.
 * Logique pure. Mesuré sur 469 rapides, décembre 2026.
 */
import { devOk } from './drill';
import { OUT } from './early';
import type { Meet } from './played';
import { myWp } from './stats';
import type { Game, PosState } from './types';

const DAY = 864e5, mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length, pts = (g: Game) => (g.res === 'W' ? 100 : g.res === 'D' ? 50 : 0);
const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(mean(l.map(x => (x - m) ** 2))); };
/** Tes chances après 12 coups ; une partie finie avant n'a pas de sortie. */
export const exitOf = (g: Game): number | null => { const w = myWp(g); return w && w.length > OUT ? w[OUT] : null; };
/** La dispersion d'une partie à l'autre, mesurée sur toutes les ouvertures : sur dix parties seulement, celle d'une ouverture ne veut rien dire. */
export interface Spread { exit: number; rest: number }
export function spreadOf(games: Game[]): Spread { const G = games.filter(g => exitOf(g) != null); return G.length < 20 ? { exit: 17, rest: 45 } : { exit: sd(G.map(g => exitOf(g)!)), rest: sd(G.map(g => pts(g) - exitOf(g)!)) }; }

export interface Result {
  n: number; w: number; d: number; l: number;
  /** La sortie, sa marge à 95 %, et si l'écart à 50 dépasse le hasard. */
  out: number; err: number; sure: boolean;
  /** Ce que tu marques ensuite, moins ce que la sortie promettait. */
  rest: number; restErr: number; restSure: boolean;
}
export function resultOf(games: Game[], s: Spread): Result | null {
  const G = games.filter(g => exitOf(g) != null), n = G.length; if (!n) return null;
  const out = mean(G.map(g => exitOf(g)!)), rest = mean(G.map(g => pts(g) - exitOf(g)!)), err = 1.96 * s.exit / Math.sqrt(n), restErr = 1.96 * s.rest / Math.sqrt(n), k = (r: string) => G.filter(g => g.res === r).length;
  return { n, w: k('W'), d: k('D'), l: k('L'), out, err, sure: Math.abs(out - 50) > err, rest, restErr, restSure: Math.abs(rest) > restErr };
}
/** Qui quitte la ligne le premier : toi avec un coup aussi bon, toi avec un coup à corriger, ou lui. */
export function leaversOf(games: Game[]): { fine: number; fix: number; him: number } {
  const o = { fine: 0, fix: 0, him: 0 };
  for (const g of games) { if (g.a?.status === 'gap') o.him++; else if (g.a?.status === 'dev') o[g.a.soft || devOk(g) ? 'fine' : 'fix']++; }
  return o;
}

/* ---------- la preuve ---------- */
/** Quand tu as appris une position. Avant décembre 2026 l'app ne gardait que le dernier passage : on remonte alors d'un intervalle, au plus court. */
export const learnedAt = (s: PosState | undefined): number | null => (!s?.reps || !s.last ? null : s.first ?? (s.reps > 1 ? s.last - (s.ivl ?? 0) / (s.ease || 2.3) * DAY : s.last));
export interface Proof { before: [number, number]; after: [number, number]; never: [number, number] }
/** Le bon coup dans tes parties, sur les positions apprises (avant et après) et sur les autres : [passages, bons coups]. Le tout premier coup et le deuxième ne comptent pas. */
export function proofOf(evs: Iterable<[string, Meet[]]>, st: (id: string) => PosState | undefined, sys?: Set<string>): Proof {
  const p: Proof = { before: [0, 0], after: [0, 0], never: [0, 0] };
  for (const [id, l] of evs) { const t = learnedAt(st(id));
    for (const e of l) { if (e.ply < 4 || (sys && !sys.has(e.sys))) continue; const k = t == null ? p.never : e.t < t ? p.before : p.after; k[0]++; if (e.ok) k[1]++; } }
  return p;
}
/** La sortie avant et après la date `t` ; `need` : les parties qui manquent pour comparer (dix de chaque côté). */
export function exitShift(games: Game[], t: number, s: Spread, min = 10): { before: number; after: number; a: number; b: number; sure: boolean } | { need: number } | null {
  const G = games.filter(g => exitOf(g) != null), A = G.filter(g => g.t * 1000 < t).map(g => exitOf(g)!), B = G.filter(g => g.t * 1000 >= t).map(g => exitOf(g)!);
  if (A.length < min) return null; if (B.length < min) return { need: min - B.length };
  const a = mean(A), b = mean(B); return { before: a, after: b, a: A.length, b: B.length, sure: Math.abs(b - a) > 1.96 * s.exit * Math.sqrt(1 / A.length + 1 / B.length) };
}
