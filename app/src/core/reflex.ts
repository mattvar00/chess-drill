/**
 * Le piège de la position : le coup que les joueurs de 1900 jouent ici par réflexe, et ce qu'il coûte.
 * Maia donne la part des joueurs, Stockfish le prix (scripts/trunk/reflexes.py). Le coach ne parle que là : ailleurs, le coup se comprend seul.
 */
import data from '../data/reflexes.json';
export interface Reflex { san: string; n: number; reply: string; why: string; uci: string }
const R = data as unknown as Record<string, [string, number, string, string, string]>;
export const reflexOf = (card: string): Reflex | undefined => { const r = R[card]; return r && { san: r[0], n: r[1], reply: r[2], why: r[3], uci: r[4] }; };
/** « Le piège : 4 joueurs sur 10 jouent Cf3. Il répond e5 et tu perds une pièce. » */
export const trapText = (r: Reflex): string => `Le piège : ${r.n} joueurs sur 10 jouent ${r.san}. Il répond ${r.reply} et ${r.why}.`;
