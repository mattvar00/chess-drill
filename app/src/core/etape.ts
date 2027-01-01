/**
 * Où une ouverture me coûte plus que les autres : au début (les coups du cours, mal joués dans mes vraies parties) ou dans la suite (les dix coups
 * après en être sorti, moi moins l'adversaire, face à ma moyenne). Le seuil tient compte du nombre d'ouvertures regardées : on ne dit rien quand
 * le hasard suffit. Logique pure.
 */
import type { Meet } from './played';
import type { BotRec } from './torpille';
import type { Game } from './types';
export type Etape = 'debut' | 'suite';
/** `SEUR` : le plus grand écart que le hasard donne 1 fois sur 20 parmi 18 ouvertures (2 000 mélanges, janvier 2027). */
const SPAN = 20, MIN = 10, SEUR = 2.75, mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
/** La chance d'avoir au moins `k` erreurs sur `n` au taux `q`. */
const tail = (k: number, n: number, q: number) => { let P = 0, t = (1 - q) ** n; for (let i = 0; i <= n; i++) { if (i >= k) P += t; t *= (n - i) / (i + 1) * q / (1 - q); } return P; };
function gap(g: Game): number { const w = g.wp!, d = (g.a?.ply ?? g.a?.depth ?? 4) + 1; let s = 0; for (let i = d; i < Math.min(d + SPAN, w.length - 1); i++) { const wh = i % 2 === 0, l = Math.max(0, wh ? w[i] - w[i + 1] : w[i + 1] - w[i]); s += wh === (g.color === 'w') ? l : -l; } return s; }
export function etapesOf(by: Map<string, Game[]>, met: Iterable<Meet[]>): Map<string, Etape> {
  const L = [...by].map(([k, G]) => ({ k, G: G.filter(g => g.tc === 'rapid' && g.wp?.length), n: 0, ko: 0 })).filter(x => x.G.length >= MIN), out = new Map<string, Etape>(); if (L.length < 2) return out;
  const of = new Map(L.flatMap(x => x.G.map(g => [g.id, x] as const))); for (const l of met) for (const e of l) { const x = e.ply >= 4 ? of.get(e.game) : undefined; if (x) { x.n++; if (!e.ok) x.ko++; } }
  const N = L.reduce((a, x) => a + x.n, 0), K = L.reduce((a, x) => a + x.ko, 0), D = L.map(x => x.G.map(gap)), all = D.flat(), mu = mean(all), sd = Math.sqrt(mean(all.map(v => (v - mu) ** 2)));
  L.forEach((x, i) => { const q = (K - x.ko) / Math.max(1, N - x.n);
    if (x.ko >= 3 && q > 0 && tail(x.ko, x.n, q) < .05 / L.length) out.set(x.k, 'debut'); else if ((mean(D[i]) - mu) / (sd / Math.sqrt(D[i].length)) > SEUR) out.set(x.k, 'suite'); });
  return out;
}

const DAY = 864e5;
/** Où mes parties d'une ouverture quittent le cours : les coups jusque-là, le chemin le plus fréquent d'abord. Joué contre le Némésis il y a peu, il passe derrière. */
export function exitPath(games: Game[], recs: BotRec[] = [], now = Date.now()): string[] | null {
  const n = new Map<string, number>(); for (const g of games) { const d = g.a?.ply ?? g.a?.depth ?? 0; if (g.tc !== 'rapid' || d < 6 || d > 24 || g.sans.length < d + 10) continue; const k = g.sans.slice(0, d).join(' '); n.set(k, (n.get(k) ?? 0) + 1); }
  const last = (k: string) => recs.reduce((a, r) => (r.line === suiteId(k.split(' ')) && r.t > a ? r.t : a), 0), rest = (k: string) => { const t = last(k); return t ? Math.min(1, .05 + (now - t) / DAY / 14) : 1; };
  return [...n].map(([k, c]) => ({ k, s: c * rest(k) })).sort((a, b) => b.s - a.s || a.k.localeCompare(b.k))[0]?.k.split(' ') ?? null;
}
/** Le nom d'une partie « suite » dans mes résultats contre le Némésis. */
export const suiteId = (path: string[]) => `suite:${path.join(' ')}`;
/** Jouée aujourd'hui contre le Némésis, une ouverture laisse la place aux autres. */
export const rested = (key: string, recs: BotRec[], now = Date.now()) => !recs.some(r => r.key === key && now - r.t < DAY / 2);
/** Un tirage au sort pesé : le même tant que `seed` ne change pas, pour que la carte annonce bien ce qui sera joué. */
export function draw<T>(L: T[], weight: (x: T) => number, seed: string): T | undefined {
  let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
  let r = (h >>> 0) / 2 ** 32 * L.reduce((a, x) => a + weight(x), 0); for (const x of L) if ((r -= weight(x)) < 0) return x; return L[L.length - 1];
}
/** Où j'en suis dans une ouverture, sur mes rapides : mes bons coups aux passages du cours, et les parties où, dans les dix coups après en être sorti, je n'ai pas perdu plus que l'adversaire. Sous dix, le compte ne dit rien : `null`. */
export function countsOf(games: Game[], met: Iterable<Meet[]>): Record<Etape, [number, number] | null> {
  const G = games.filter(g => g.tc === 'rapid' && g.wp?.length), ids = new Set(G.map(g => g.id)), L = G.filter(g => g.wp!.length > (g.a?.ply ?? g.a?.depth ?? 4) + 11); let n = 0, ok = 0; for (const l of met) for (const e of l) if (e.ply >= 4 && ids.has(e.game)) { n++; if (e.ok) ok++; }
  return G.length < MIN ? { debut: null, suite: null } : { debut: n < MIN ? null : [ok, n], suite: L.length < MIN ? null : [L.filter(g => gap(g) <= 0).length, L.length] };
}
