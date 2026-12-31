/**
 * L'usure : une partie perdue sans faute. Chaque coup ne coûte que 1 ou 2 %, aucun n'arrête la partie, et au bout de dix coups la position est mauvaise.
 * Contre un humain ça se compense, il fait pareil ; le Némésis, lui, ne rend rien. On compte ce qui a fondu en dehors des erreurs déjà relevées, on
 * cherche le bon coup qui revenait plusieurs fois et que je n'ai pas joué, et ce qu'il préparait. Logique pure.
 */
import { Chess, tryMove, uciToObj, type Move } from './chess';
import { does, passed, said, type Moment } from './relecture';
import type { Color } from './types';

/** `from`, `to` : demi-coups ; `a`, `b` : mes chances au plus haut, puis à la fin ; `lost` : ce qui a fondu sans faute ; `n` : mes coups dans l'intervalle. */
export interface Slide { from: number; to: number; a: number; b: number; lost: number; n: number; pivot: Moment | null; /** Combien de fois ce coup était le bon, à très peu près. */ times: number }
/** Ce que le moteur pensait à mon tour : ses meilleurs coups et mes chances après chacun. */
export type Seen = { uci: string; w: number }[];
/** Moins que ça ne se dit pas : le calcul rapide d'un téléphone bouge de quelques points. */
const WORN = 6, /** Deux coups aussi bons, à ça près. */ NEAR = 2;

/** Là où j'étais le mieux, après l'ouverture, à mon tour de jouer. -1 si la partie est trop courte. */
export function peak(W: number[], side: Color): number { const mine = side === 'w' ? 0 : 1; let p = -1; for (let i = 6; i < W.length - 1; i++) if (i % 2 === mine && (p < 0 || W[i] > W[p])) p = i; return p; }
export function slide(sans: string[], W: number[], side: Color, seen: (i: number) => Seen | null, moments: Moment[], least = WORN): Slide | null {
  const end = W.length - 1, p = peak(W, side); if (p < 0) return null;
  const big = moments.filter(m => m.kind === 'slip' && m.i >= p).reduce((a, m) => a + m.loss, 0), lost = W[p] - W[end] - big; if (lost < least) return null;
  const mine = side === 'w' ? 0 : 1, c = new Chess(), N: { i: number; fen: string; m: Move; loss: number; good: Map<string, Move> }[] = [];
  for (let i = 0; i < sans.length; i++) { const fen = c.fen(), m = tryMove(c, sans[i]); if (!m) return null; if (i < p || i % 2 !== mine || moments.some(x => x.i === i && x.kind === 'slip')) continue;
    const L = seen(i) ?? [], top = Math.max(...L.map(l => l.w)), good = new Map<string, Move>(); for (const l of L) if (top - l.w <= NEAR) { const y = tryMove(new Chess(fen), uciToObj(l.uci)); if (y) good.set(y.piece + y.to, y); } N.push({ i, fen, m, loss: W[i] - W[i + 1], good }); }
  // le même geste (une pièce, une case), bon plusieurs fois et jamais joué
  const count = new Map<string, number>(); for (const x of N) if (x.good.size && !x.good.has(x.m.piece + x.m.to)) for (const g of x.good.keys()) count.set(g, (count.get(g) ?? 0) + 1);
  for (const x of N) count.delete(x.m.piece + x.m.to);
  const [g, times] = [...count].sort((a, b) => b[1] - a[1])[0] ?? ['', 0], pool = N.filter(x => (times >= 2 ? x.good.has(g) : x.good.size && !x.good.has(x.m.piece + x.m.to))).sort((a, b) => b.loss - a.loss), x = pool[0]; let pivot: Moment | null = null;
  if (x && (times >= 2 || x.loss >= 2)) { const y = times >= 2 ? x.good.get(g)! : [...x.good.values()][0], loss = Math.max(0, x.loss); pivot = { i: x.i, kind: 'slip', fen: x.fen, prev: null, san: x.m.san, uci: x.m.from + x.m.to + (x.m.promotion ?? ''), good: { uci: y.from + y.to + (y.promotion ?? ''), san: y.san, text: '' }, wb: W[x.i], wa: W[x.i] - loss, loss, find: null, why: '', reply: [], line: [], me: null, level: null }; }
  return { from: p, to: end, a: Math.round(W[p]), b: Math.round(W[end]), lost: Math.round(lost), n: N.length, pivot, times: times >= 2 ? times : 1 };
}
/** Ce qu'il prépare : le coup qu'il jouerait si je passais, et ce que ce coup fait. `u` : ce coup, trouvé par le moteur dans `passed(fen)`, ou dans `fen` si c'est à lui. */
export function plan(fen: string, side: Color, u: string, bare = false): string {
  const f = fen.split(' ')[1] === side ? passed(fen) : fen, m = f ? tryMove(new Chess(f), uciToObj(u)) : null; if (!m || m.san.startsWith('O-O')) return '';
  // un simple échange n'est pas un plan
  const g = new Chess(f), y = m.captured ? tryMove(g, uciToObj(u)) : null; if (y && 'pnbrq'.indexOf(m.captured!) <= 'pnbrq'.indexOf(m.piece) + (m.piece === 'n' ? 1 : 0) && (g.attackers(m.to as never, side) as string[]).length) return '';
  const d = bare ? '' : does(f, m, false); return `${said(m.san, m.color)}${d ? `, qui ${d}` : ''}`;
}
