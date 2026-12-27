/**
 * Le plan, joué jusqu'à ce que la position soit calme : à la fin d'une ligne qui s'arrête en plein échange, ses une ou deux réponses
 * principales, et les coups qui en font un avantage. Calculé d'avance (scripts/trunk/suites.py), aucun moteur ne tourne ici.
 */
import data from '../data/suites.json';
import { Chess, tryMove, type Move } from './chess';
import { matPhrase } from './review';
import type { Color } from './types';

export interface Suite { /** Sa réponse, mon coup, sa réponse… */ sans: string[]; /** L'évaluation avant et après chacun de mes coups, de mon côté. */ ev: number[] }
const S = data as unknown as Record<string, [string, number[]][] | undefined>;
export const suitesOf = (line: string): Suite[] => (S[line] ?? []).map(([s, ev]) => ({ sans: s.split(' '), ev }));

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }, NAME: Record<string, string> = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' };
const his = (t: string) => (t === 'r' || t === 'q' ? 'sa ' : 'son ') + NAME[t], the = (t: string) => (t === 'r' || t === 'q' ? 'la ' : 'le ') + NAME[t];
/** Ce que fait mon coup, en quelques mots, lu sur l'échiquier. `before` : la position avant, `prev` : son dernier coup. Vide s'il n'y a rien de simple à dire. */
export function tell(before: Chess, san: string, prev: Move | null): string {
  const g = new Chess(before.fen()), m = tryMove(g, san); if (!m) return '';
  if (g.isCheckmate()) return 'Mat.';
  const chk = g.isCheck() ? ' avec échec' : '';
  if (m.captured) return prev?.captured && prev.to === m.to ? `Reprends${m.piece === 'p' ? ' du pion' : m.piece === 'q' ? ' de la dame' : m.piece === 'r' ? ' de la tour' : ` du ${NAME[m.piece]}`}${chk}.` : `Prends ${the(m.captured)}${chk}.`;
  if (/^O-O/.test(m.san)) return 'Roque : ton roi est à l\'abri.';
  // une pièce plus chère, ou sans défenseur, que mon coup attaque
  const me = m.color, f = g.fen().split(' '); f[1] = me; f[3] = '-'; let hit: { t: string; v: number } | null = null;
  try { const h = new Chess(f.join(' ')); for (const x of h.moves({ square: m.to, verbose: true }) as Move[]) if (x.captured && x.captured !== 'k' && (VAL[x.captured] > VAL[m.promotion ?? m.piece] || !h.isAttacked(x.to, me === 'w' ? 'b' : 'w'))) if (!hit || VAL[x.captured] > hit.v) hit = { t: x.captured, v: VAL[x.captured] }; } catch { /* roi en prise dans la position retournée : on ne dit rien */ }
  if (chk) return hit ? `Échec, et tu attaques ${his(hit.t)}.` : 'Échec.';
  if (hit) return `Attaque ${his(hit.t)}.`;
  if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === (me === 'w' ? '1' : '8')) return `Sors ton ${NAME[m.piece]}.`;
  return '';
}
/** Le matériel, de mon côté, en pions. */
export function material(g: Chess, me: Color): number { let s = 0; for (const r of g.board()) for (const p of r) if (p && p.type !== 'k') s += (p.color === me ? 1 : -1) * VAL[p.type]; return s; }
/** Ce que tu as au bout : d'abord ce qui se compte, sinon ce qui se voit. `e` : l'évaluation, de ton côté. */
export function outcome(g: Chess, me: Color, e: number): string {
  if (g.isCheckmate()) return 'Mat.';
  const d = material(g, me), him = me === 'w' ? 'b' : 'w'; if (d >= 6) return 'Tu as gagné beaucoup de matériel.'; if (d > 0) return `Tu as ${matPhrase(d)} de plus.`;
  const P = g.board().flat().filter((p): p is NonNullable<typeof p> => !!p), of = (c: Color, t: string) => P.filter(p => p.color === c && p.type === t), k = of(him, 'k')[0].square;
  if (d < 0) return e >= 50 ? `Il a ${matPhrase(-d)} de plus, mais ta position vaut plus.` : `Il a ${matPhrase(-d)} de plus, et tu as du jeu en échange.`;
  if (/^[de][18]$/.test(k) && !g.getCastlingRights(him).k && !g.getCastlingRights(him).q) return 'Son roi est resté au centre.';
  if (of(me, 'b').length === 2 && of(him, 'b').length < 2) return 'Tu as la paire de fous.';
  const files = of(him, 'p').map(p => p.square[0]), iso = of(him, 'p').find(p => 'cde'.includes(p.square[0]) && ![-1, 1].some(i => files.includes(String.fromCharCode(p.square.charCodeAt(0) + i))));
  if (iso) return `Son pion ${iso.square} est isolé.`;
  return e >= 50 ? 'Rien ne pend chez toi, et tu restes mieux.' : 'Tout est calme : à toi de jouer.';
}
