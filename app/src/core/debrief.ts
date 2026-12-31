/**
 * Le débrief : ce que ta dernière journée de parties dit de toi, partie par partie. Logique pure.
 * Une partie = un seul moment, celui qui a compté le plus : ta plus grosse perte de chances si tu n'as pas gagné,
 * la plus grosse erreur adverse si tu as gagné.
 */
import type { Game } from './types';
import { plyTimes } from './clock';
import { myWp } from './stats';

/** À partir de cette perte (points de chances), un de tes coups « coûte ». */
export const COST = 15;
/** Au-dessus de ces chances, tu étais gagnant ; en dessous du complément, perdant. */
export const WON = 80;

export interface Moment { ply: number; mine: boolean; before: number; after: number; secs: number | null }
export interface DayFacts {
  n: number; w: number; d: number; l: number; ready: number;
  /** Précision moyenne, sur les parties analysées. */
  acc: number | null;
  /** Parties où tu as eu au moins 80 % de chances, et celles que tu as gagnées. */
  won: number; kept: number;
  /** Tes coups qui coûtent au moins 15 points. */
  costly: number;
  /** Ton classement avant la première partie du jour et après la dernière (même cadence). */
  elo: [number, number] | null;
}

const dayOf = (t: number) => { const d = new Date(t * 1000); return d.getFullYear() * 1e4 + d.getMonth() * 100 + d.getDate(); };
/** Les parties de ta dernière journée de jeu, de la plus récente à la plus ancienne. Le bullet ne se débriefe pas. */
export const lastDay = (games: Game[], ignored: Record<string, unknown> = {}): Game[] => playDays(games, ignored)[0] ?? [];
/** Tes journées de jeu, la dernière d'abord ; dans chacune, les parties de la plus récente à la plus ancienne. */
export function playDays(games: Game[], ignored: Record<string, unknown> = {}): Game[][] {
  const out = new Map<number, Game[]>();
  for (const g of games.filter(g => g.tc !== 'bullet' && !ignored[g.id]).sort((a, b) => b.t - a.t)) { const d = dayOf(g.t); (out.get(d) ?? out.set(d, []).get(d)!).push(g); }
  return [...out.values()];
}

/** Le moment d'une partie analysée ; null si aucun coup n'a fait bouger la partie (moins de 5 points). */
export function momentOf(g: Game): Moment | null {
  const w = myWp(g); if (!w) return null;
  const mine = g.res !== 'W', secs = plyTimes(g.clocks, g.tcs, g.sans.length); let best: Moment | null = null, top = 5;
  for (let i = 0; i + 1 < w.length && i < g.sans.length; i++) { if (((i % 2 === 0) === (g.color === 'w')) !== mine) continue;
    const d = mine ? w[i] - w[i + 1] : w[i + 1] - w[i]; if (d < top || (best && d === top)) continue;
    top = d; best = { ply: i, mine, before: Math.round(w[i]), after: Math.round(w[i + 1]), secs: secs[i] }; }
  return best;
}
/** Tes chances au plus haut et au plus bas de la partie. */
export function range(g: Game): [number, number] | null { const w = myWp(g); return w ? [Math.max(...w), Math.min(...w)] : null; }

/** Une partie non gagnée qui était déjà compromise au 12ᵉ coup. */
export const lostEarly = (g: Game) => { const w = myWp(g); return !!w && g.res !== 'W' && w.length > 24 && w[24] <= 30 && Math.max(...w.slice(0, 25)) < WON; };

export function dayFacts(day: Game[], all: Game[]): DayFacts {
  const f: DayFacts = { n: day.length, w: 0, d: 0, l: 0, ready: 0, acc: null, won: 0, kept: 0, costly: 0, elo: null }; let acc = 0, na = 0;
  for (const g of day) { if (g.res === 'W') f.w++; else if (g.res === 'D') f.d++; else f.l++;
    const w = myWp(g); if (!w || !g.st) continue; f.ready++;
    if (g.st.acc != null) { acc += g.st.acc; na++; }
    if (Math.max(...w) >= WON) { f.won++; if (g.res === 'W') f.kept++; }
    for (let i = g.color === 'w' ? 0 : 1; i + 1 < w.length && i < g.sans.length; i += 2) if (w[i] - w[i + 1] >= COST) f.costly++; }
  if (na) f.acc = Math.round(acc / na);
  const tc = day[0]?.tc, same = day.filter(g => g.tc === tc), first = same[same.length - 1];
  const prev = first && all.filter(g => g.tc === tc && g.t < first.t).sort((a, b) => b.t - a.t)[0];
  if (prev) f.elo = [prev.myElo, same[0].myElo];
  return f;
}

/** Ce que la journée dit en une ou deux phrases : d'abord les positions gagnantes, puis le nombre de coups qui coûtent. (Pas leur vitesse : mesurée, elle n'explique pas tes erreurs.) */
export function dayWords(f: DayFacts): string[] {
  const out: string[] = [];
  if (f.won) out.push(f.kept === f.won ? (f.won === 1 ? 'Une position gagnante, une victoire.' : `${f.won} positions gagnantes, toutes converties.`) : `Gagnant dans ${f.won} partie${f.won > 1 ? 's' : ''}, tu en as gagné ${f.kept || 'aucune'}.`);
  const n = f.w + f.d + f.l; if (f.costly) out.push(`${f.costly === 1 ? 'Une seule grosse erreur' : `${f.costly} grosses erreurs`}${n > 1 ? ` en ${n} parties` : ''}.`);
  else if (f.ready) out.push('Aucune grosse erreur.');
  return out;
}

/** Pourquoi une défaite : une seule raison par partie, la première qui s'applique dans cet ordre. */
export type Cause = 'temps' | 'gagnante' | 'ouverture' | 'coup' | 'erreurs' | 'usure';
export const CAUSES: Record<Cause, string> = { gagnante: 'Gagnante, puis perdue', coup: 'Basculée sur un seul coup', ouverture: "Mal sortie de l'ouverture", erreurs: 'Plusieurs grosses erreurs', usure: 'Perdue petit à petit', temps: 'Perdue au temps seulement' };
export function causeOf(g: Game): Cause | null {
  const w = myWp(g); if (g.res !== 'L' || !w || !g.st) return null;
  if (g.rr === 'timeout' && w[w.length - 1] >= 40) return 'temps';
  if (Math.max(...w) >= WON) return 'gagnante';
  if (lostEarly(g)) return 'ouverture';
  const d: number[] = []; for (let i = g.color === 'w' ? 0 : 1; i + 1 < w.length && i < g.sans.length; i += 2) if (w[i] - w[i + 1] >= COST) d.push(w[i] - w[i + 1]);
  d.sort((a, b) => b - a);
  return !d.length ? 'usure' : d.length === 1 || d[0] >= 2 * d[1] ? 'coup' : 'erreurs';
}
/** Les défaites d'une journée rangées par raison, la plus fréquente d'abord. */
export function whyLost(day: Game[]): { cause: Cause; games: Game[] }[] {
  const m = new Map<Cause, Game[]>(); for (const g of day) { const c = causeOf(g); if (c) (m.get(c) ?? m.set(c, []).get(c)!).push(g); }
  return [...m].map(([cause, games]) => ({ cause, games })).sort((a, b) => b.games.length - a.games.length);
}
/** Mon classement au fil de la journée, dans sa cadence principale : avant la première partie, puis après chacune (de la plus ancienne à la plus récente). */
export function eloPath(day: Game[], all: Game[]): { games: Game[]; elo: number[] } | null {
  const n = new Map<string, number>(); for (const g of day) n.set(g.tc, (n.get(g.tc) ?? 0) + 1); const tc = [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  const games = day.filter(g => g.tc === tc && g.myElo).reverse(); if (!games.length) return null;
  const prev = all.filter(g => g.tc === tc && g.t < games[0].t && g.myElo).sort((a, b) => b.t - a.t)[0];
  return { games, elo: [prev?.myElo ?? games[0].myElo, ...games.map(g => g.myElo)] };
}
/** La plus longue série de victoires ou de défaites, de telle partie à telle partie. */
export function runOf(p: { games: Game[] }, r: 'W' | 'L'): [number, number] { let best = [0, 0], n = 0; p.games.forEach((g, i) => { n = g.res === r ? n + 1 : 0; if (n > best[0]) best = [n, i]; }); return [best[1] - best[0] + 1, best[1]]; }
const NUM = ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'], say = (n: number) => NUM[n] ?? String(n);
/** Le trajet de la journée en une phrase : la plus longue série, sinon le plus haut ou le plus bas, sinon rien de marquant. Des faits, pas une cause. */
export function dayStory(p: { games: Game[]; elo: number[] }): string {
  const run = (r: 'W' | 'L') => { const [i, k] = runOf(p, r); return { n: k - i + 1, from: p.elo[i], to: p.elo[k + 1] }; };
  const L = run('L'), W = run('W'), a = p.elo[0], z = p.elo[p.elo.length - 1], hi = Math.max(...p.elo), lo = Math.min(...p.elo);
  if (L.n >= 4 && L.n >= W.n && z <= a) return `${say(L.n)} défaites de suite : de ${L.from} à ${L.to}.`;
  if (W.n >= 4 && z > a) return `${say(W.n)} victoires de suite : de ${W.from} à ${W.to}.`;
  if (lo <= a - 20 && z - lo >= 20) return `Tombé à ${lo}, remonté à ${z}.`;
  if (hi >= a + 15 && hi - z >= 20) return `Monté à ${hi}, redescendu à ${z}.`;
  return z - a >= 10 ? `De ${a} à ${z}.` : a - z >= 10 ? `De ${a} à ${z}, sans longue série.` : `Parti de ${a}, arrivé à ${z}.`;
}
