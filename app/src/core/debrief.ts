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
/** Un coup joué en autant de secondes ou moins est un coup rapide. */
export const FAST = 5;

export interface Moment { ply: number; mine: boolean; before: number; after: number; secs: number | null }
export interface DayFacts {
  n: number; w: number; d: number; l: number; ready: number;
  /** Précision moyenne, sur les parties analysées. */
  acc: number | null;
  /** Parties où tu as eu au moins 80 % de chances, et celles que tu as gagnées. */
  won: number; kept: number;
  /** Tes coups qui coûtent au moins 15 points, et ceux joués en 5 secondes ou moins. */
  costly: number; fast: number;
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
  const f: DayFacts = { n: day.length, w: 0, d: 0, l: 0, ready: 0, acc: null, won: 0, kept: 0, costly: 0, fast: 0, elo: null }; let acc = 0, na = 0;
  for (const g of day) { if (g.res === 'W') f.w++; else if (g.res === 'D') f.d++; else f.l++;
    const w = myWp(g); if (!w || !g.st) continue; f.ready++;
    if (g.st.acc != null) { acc += g.st.acc; na++; }
    if (Math.max(...w) >= WON) { f.won++; if (g.res === 'W') f.kept++; }
    const secs = plyTimes(g.clocks, g.tcs, g.sans.length);
    for (let i = g.color === 'w' ? 0 : 1; i + 1 < w.length && i < g.sans.length; i += 2) if (w[i] - w[i + 1] >= COST) { f.costly++; if (secs[i] != null && secs[i]! <= FAST) f.fast++; } }
  if (na) f.acc = Math.round(acc / na);
  const tc = day[0]?.tc, same = day.filter(g => g.tc === tc), first = same[same.length - 1];
  const prev = first && all.filter(g => g.tc === tc && g.t < first.t).sort((a, b) => b.t - a.t)[0];
  if (prev) f.elo = [prev.myElo, same[0].myElo];
  return f;
}

/** Ce que la journée dit en une ou deux phrases : d'abord les positions gagnantes, puis la vitesse des coups qui coûtent. */
export function dayWords(f: DayFacts): string[] {
  const out: string[] = [];
  if (f.won) out.push(f.kept === f.won ? (f.won === 1 ? 'Une position gagnante, une victoire.' : `${f.won} positions gagnantes, toutes converties.`) : `Gagnant dans ${f.won} partie${f.won > 1 ? 's' : ''}, tu en as gagné ${f.kept || 'aucune'}.`);
  if (f.costly === 1) out.push(f.fast ? `Ton seul coup qui coûte est parti en ${FAST} secondes ou moins.` : 'Un seul coup qui coûte.');
  else if (f.costly) out.push(f.fast ? `${f.fast} de tes ${f.costly} coups qui coûtent ${f.fast > 1 ? 'sont partis' : 'est parti'} en ${FAST} secondes ou moins.` : `Aucun de tes ${f.costly} coups qui coûtent n'est parti trop vite.`);
  else if (f.ready) out.push('Aucun coup qui coûte vraiment.');
  return out;
}
