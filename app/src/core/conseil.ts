/**
 * Un conseil pendant une partie contre mon Némésis : trois marches, de la question au coup. Il aide à réfléchir, il ne joue pas à ma place ; un
 * coup soufflé ne compte pas comme trouvé. Logique pure.
 */
import { Chess, tryMove, uciToObj } from './chess';
import { does, parried, type Moment } from './relecture';
import type { Idea } from './types';

const tokens = (s: string) => s.split(' ').filter(Boolean);
/** L'idée du cours qui vaut ici : celle dont la partie vient d'atteindre une position type. Avant ou longtemps après, ce qu'elle dit ne se voit pas sur l'échiquier. */
export function planAt(fil: Idea[] | null, sans: string[]): Idea | null {
  let best: Idea | null = null, far = 0; for (const x of fil ?? []) for (const e of x.essais ?? []) { const L = tokens(e.m); let k = 0; while (k < L.length && L[k] === sans[k]) k++; if (k === L.length && k >= 4 && sans.length - k <= 3 && k > far) { far = k; best = x; } }
  return best;
}
/** L'idée la plus proche de la ligne que la partie va suivre : ce qu'on me dit avant de commencer, quand je connais peu l'ouverture. */
export function briefing(fil: Idea[] | null, path: string[]): Idea | null { let best = fil?.[0] ?? null, far = -1; for (const x of fil ?? []) for (const e of x.essais ?? []) { const L = tokens(e.m); let k = 0; while (k < L.length && L[k] === path[k]) k++; if (k > far) { far = k; best = x; } } return best; }
const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }, MINE: Record<string, string> = { q: 'Ta dame', r: 'Ta tour', b: 'Ton fou', n: 'Ton cavalier' };
/** Ma pièce la plus chère attaquée par moins cher qu'elle, ou sans défenseur. */
function attacked(fen: string): string {
  const c = new Chess(fen), me = c.turn(), he = me === 'w' ? 'b' : 'w'; let top: { type: string; square: string } | null = null;
  for (const r of c.board()) for (const x of r) if (x && x.color === me && MINE[x.type]) { const A = c.attackers(x.square, he); if (A.length && (!c.attackers(x.square, me).length || Math.min(...A.map(s => VAL[c.get(s)!.type])) < VAL[x.type]) && (!top || VAL[x.type] > VAL[top.type])) top = x; }
  return top ? `${MINE[top.type]} ${top.square} est attaqué${'qr'.includes(top.type) ? 'e' : ''}. Où ${'qr'.includes(top.type) ? 'va-t-elle' : 'va-t-il'}, ou que joues-tu de plus fort ?` : '';
}
/**
 * La première marche : ce qu'il menace, sinon l'idée du cours, sinon ce qu'il faut regarder. Jamais le coup. `best` : le bon coup ; `menace` : le
 * sien, si je passais mon tour.
 */
export function nudge(fen: string, best: string, menace: string | null, plan: Idea | null): string {
  const c = new Chess(fen), m = tryMove(c, uciToObj(best)); if (new Chess(fen).isCheck()) return 'Échec. Trois réponses : prendre, parer, ou bouger le roi.';
  const hung = attacked(fen); if (hung) return hung;
  if (menace) { const t = parried({ fen, menace, good: { uci: best, san: '', text: '' } } as unknown as Moment)[0]; if (t) return `${t.replace('Il menaçait', 'Il menace')} Que réponds-tu ?`; }
  if (plan) return plan.idee; if (!m) return 'Échecs, prises, menaces : vérifie-les dans cet ordre.';
  if (m.san.includes('+') || m.san.includes('#')) return 'Regarde tes échecs.'; if (m.san.startsWith('O-O')) return 'Ton roi est encore au centre.';
  const d = does(fen, m, true); if (m.captured) return 'Une prise est bonne ici. Laquelle ?'; if (/attaque|cloue/.test(d)) return 'Une de ses pièces peut être attaquée.';
  if (m.piece === 'p') return /[cdef]/.test(m.to[0]) ? 'C\'est le moment de toucher au centre.' : 'Un coup de pion prépare la suite. De quel côté veux-tu jouer ?';
  return 'nb'.includes(m.piece) && m.from[1] === (m.color === 'w' ? '1' : '8') ? 'Une de tes pièces n\'est pas encore sortie.' : 'Quelle est ta pièce la moins utile ? Améliore-la.';
}
