/**
 * Mes bêtes noires : les débuts où je m'en sors le plus mal dans mes vraies parties. Le bot ne joue que ça.
 * Un début est une suite de coups qui finit par un coup adverse. On regarde surtout mes chances après 12 coups (bien plus stables que le
 * score), un peu les points pris, et on se méfie des petits nombres : un écart sur cinq parties compte moins que le même sur vingt.
 */
import type { Color, Game } from './types';
import { OUT } from './early';
import { myWp } from './stats';

export interface Spot { key: string; side: Color; /** Les coups qui y mènent, le dernier est à lui. */ sans: string[]; n: number; /** Points pris, sur 100. */ score: number; /** Mes chances après 12 coups. */ exit: number; games: string[]; weight: number }
/** Une partie contre le bot : le début, mes chances à la fin, les coups repris. */
export interface BotRec { t: number; key: string; w: number; redo: number; /** Le bon coup que je n'ai pas trouvé et sa raison, écrits par l'app. */ note?: string }

const DAY = 864e5, MIN = 5, FROM = 2, TO = 14, DOUBT = 8;
const outOf = (g: Game) => { const w = myWp(g)!; return w[Math.min(OUT, w.length - 1)]; }, pts = (g: Game) => (g.res === 'W' ? 100 : g.res === 'D' ? 50 : 0);
const usable = (g: Game) => g.tc === 'rapid' && g.sans.length > 10 && !!myWp(g)?.length;
/** Le même début, vu un peu plus tôt ou un peu plus loin. */
const near = (a: string, b: string) => a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ');
/** Une bête noire tenue il y a peu passe derrière les autres, puis revient ; ratée, elle reste devant. */
const rest = (r: BotRec | undefined, now: number) => { if (!r) return 1; const d = (now - r.t) / DAY; return r.w >= 50 && !r.redo ? Math.min(1, .15 + d / 14) : r.w >= 50 ? Math.min(1, .4 + d / 7) : Math.min(1, .75 + d / 2); };

/** Les débuts les plus coûteux, le pire d'abord ; deux débuts qui viennent des mêmes parties n'en font qu'un. */
export function spots(games: Game[], recs: BotRec[] = [], now = Date.now()): Spot[] {
  const G = games.filter(usable); if (G.length < 20) return [];
  const mean = (f: (g: Game) => number, l: Game[]) => l.reduce((a, g) => a + f(g), 0) / l.length, ex = mean(outOf, G), sc = mean(pts, G), by = new Map<string, Game[]>();
  for (const g of G) for (let i = FROM; i < Math.min(TO, g.sans.length); i++) if ((i % 2 === 0) !== (g.color === 'w')) { const k = `${g.color}:${g.sans.slice(0, i + 1).join(' ')}`; (by.get(k) ?? by.set(k, []).get(k)!).push(g); }
  const all: Spot[] = [];
  for (const [key, l] of by) { if (l.length < MIN) continue;
    const exit = mean(outOf, l), score = mean(pts, l), gap = (.7 * (ex - exit) + .3 * (sc - score)) * l.length / (l.length + DOUBT); if (gap <= 0) continue;
    all.push({ key, side: key[0] as Color, sans: key.slice(2).split(' '), n: l.length, score: Math.round(score), exit: Math.round(exit), games: l.map(g => g.id), weight: gap * Math.sqrt(l.length) * rest(recs.filter(r => near(r.key, key)).sort((a, b) => b.t - a.t)[0], now) }); }
  all.sort((a, b) => b.weight - a.weight || b.sans.length - a.sans.length); const out: Spot[] = [];
  for (const s of all) { const S = new Set(s.games); if (!out.some(o => { const k = o.games.filter(id => S.has(id)).length; return k > .5 * Math.min(o.n, s.n); })) out.push(s); }
  return out;
}
/** Ce que mes vrais adversaires ont joué ici, dans la même suite de coups : chaque coup pèse par partie, plus lourd quand j'en suis mal sorti. */
export function theirMoves(games: Game[], side: Color, sans: string[]): { san: string; w: number; n: number }[] {
  const m = new Map<string, { w: number; n: number }>();
  for (const g of games) if (g.color === side && usable(g) && g.sans.length > sans.length && sans.every((s, i) => g.sans[i] === s)) { const x = m.get(g.sans[sans.length]) ?? { w: 0, n: 0 }; x.n++; x.w += outOf(g) < 45 ? 3 : 1; m.set(g.sans[sans.length], x); }
  return [...m].map(([san, x]) => ({ san, ...x })).sort((a, b) => b.w - a.w);
}
/** Le nom courant d'un début, du plus précis au plus large. Le reste prend le nom de l'ouverture du cours. */
const NAMES: [string, string][] = Object.entries({
  'd4 d5 c4 e5': 'Contre-gambit Albin', 'd4 d5 Bf4': 'Londres', 'd4 d5 Nf3': 'Londres et voisins', 'd4 d5 Nc3': 'Veresov', 'd4 e5': 'Gambit Englund', 'd4 d5 c4 dxc4': 'Gambit Dame accepté', 'd4 d5 c4 e6': 'Gambit Dame refusé', 'd4 d5 c4 c6': 'Slave', 'd4 d5 c4': 'Slave et Semi-Slave', 'd4 f5': 'Hollandaise', 'd4 c5': 'Benoni', 'd4 e6 c4 c5': 'Benoni par …e6',
  'd4 Nf6 c4 g6': 'Est-indienne', 'd4 g6': 'Est-indienne et Moderne', 'd4 Nf6 c4 e6 Nc3 Bb4': 'Nimzo-indienne', 'd4 Nf6': 'Défenses indiennes',
  'e4 c5 d4': 'Smith-Morra', 'e4 c5 c3': 'Alapin', 'e4 c5 f4': 'Grand Prix', 'e4 c5 Nc3': 'Sicilienne fermée', 'e4 c5 Bc4': 'Sicilienne 2.Bc4', 'e4 c5 Nf3 Nc6 Bb5': 'Rossolimo', 'e4 c5 Nf3 Nc6 Bc4': 'Sicilienne 3.Bc4', 'e4 c5 Nf3 Nc6 c3': 'Alapin retardée', 'e4 c5 Nf3 Nc6 Nc3': 'Sicilienne 3.Nc3', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5': 'Sveshnikov', 'e4 c5 Nf3 Nc6 d4': 'Sicilienne ouverte',
  'c4': 'Anglaise', 'Nf3': 'Réti', 'f4': 'Bird',
}).sort((a, b) => b[0].length - a[0].length);
export const spotName = (sans: string[]): string => { const s = sans.join(' ') + ' '; return NAMES.find(([k]) => s.startsWith(k + ' '))?.[1] ?? ''; };
/** « 1.d4 d5 2.Nf3 ». */
export const numbered = (sans: string[]): string => sans.map((s, i) => (i % 2 ? s : `${i / 2 + 1}.${s}`)).join(' ');
/** La dernière leçon que cette bête noire m'a donnée. */
export const lastNote = (recs: BotRec[], key: string): string => recs.filter(r => r.note && near(r.key, key)).sort((a, b) => b.t - a.t)[0]?.note ?? '';
