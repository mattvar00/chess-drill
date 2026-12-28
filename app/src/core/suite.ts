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
type Piece = { type: string; color: Color; square: string };
/** Les coups d'un camp, même si ce n'est pas à lui de jouer. */
function movesOf(g: Chess, c: Color): Move[] { const f = g.fen().split(' '); if (f[1] !== c) { f[1] = c; f[3] = '-'; } try { return new Chess(f.join(' ')).moves({ verbose: true }) as Move[]; } catch { return []; } }
/**
 * Ce qui fait vivre un avantage sans se compter en pions, du plus fort au plus discret : la sécurité de son roi, puis le dynamisme (temps
 * d'avance, activité, colonnes), puis la structure. Chaque phrase est un fait vérifié sur l'échiquier.
 */
export function features(g: Chess, me: Color): string[] {
  const him: Color = me === 'w' ? 'b' : 'w', P = g.board().flat().filter(p => !!p) as unknown as Piece[], of = (c: Color, t: string) => P.filter(p => p.color === c && p.type === t), file = (s: string) => s.charCodeAt(0) - 97, rank = (s: string) => +s[1], out: string[] = [];
  const k = of(him, 'k')[0].square, kf = file(k), kr = rank(k), castle = g.getCastlingRights(him), near = (s: string) => Math.abs(file(s) - kf) <= 1 && Math.abs(rank(s) - kr) <= 1, mine = movesOf(g, me), his = movesOf(g, him), queens = of(me, 'q').length > 0;
  // le roi : au centre sans pouvoir roquer, visé, ou sans pions devant lui
  if (queens || of(me, 'r').length === 2) {
    if (kf >= 3 && kf <= 4 && !castle.k && !castle.q) out.push('son roi est resté au centre');
    const hunters = new Set(mine.filter(m => near(m.to) && m.piece !== 'p' && m.piece !== 'k').map(m => m.from)); if (queens && hunters.size >= 3) out.push(`${hunters.size === 3 ? 'trois' : 'quatre'} de tes pièces visent son roi`);
    const up = him === 'w' ? 1 : -1, shield = of(him, 'p').filter(p => Math.abs(file(p.square) - kf) <= 1 && [1, 2].includes((rank(p.square) - kr) * up)).length; if (queens && (kf <= 2 || kf >= 5) && shield <= 1) out.push('son roi n\'a presque plus de pions devant lui');
  }
  // le dynamisme : les pièces encore à la maison, les cases, les colonnes
  const home = (c: Color) => P.filter(p => p.color === c && 'nb'.includes(p.type) && rank(p.square) === (c === 'w' ? 1 : 8)).length + (/^e[18]$/.test(of(c, 'k')[0].square) && (g.getCastlingRights(c).k || g.getCastlingRights(c).q) ? 1 : 0), lead = home(him) - home(me);
  if (lead >= 2) out.push(`tu as ${lead === 2 ? 'deux' : lead === 3 ? 'trois' : 'plusieurs'} coups d'avance`);
  if (!g.isCheck() && mine.length - his.length >= 12) out.push('tes pièces ont bien plus de cases que les siennes');
  const pf = (c: Color) => of(c, 'p').map(p => file(p.square)), open = of(me, 'r').find(r => !pf(me).includes(file(r.square)) && !pf(him).includes(file(r.square)) && !of(him, 'r').some(x => file(x.square) === file(r.square)) && mine.filter(m => m.from === r.square && m.to[0] === r.square[0]).length >= 3);
  if (open) out.push(`ta tour tient la colonne ${open.square[0]}`);
  // la structure
  if (of(me, 'b').length === 2 && of(him, 'b').length < 2) out.push('tu as la paire de fous');
  const iso = of(him, 'p').find(p => 'cde'.includes(p.square[0]) && ![-1, 1].some(i => pf(him).includes(file(p.square) + i))); if (iso) out.push(`son pion ${iso.square} est isolé`);
  return out;
}
/** Ce que tu as au bout : ce qui se compte, puis ce qui fait vivre la position. `e` : l'évaluation, de ton côté. */
export function outcome(g: Chess, me: Color, e: number): string {
  if (g.isCheckmate()) return 'Mat.';
  const d = material(g, me), F = e >= 20 ? features(g, me) : features(g, me).filter(x => /isolé|paire de fous/.test(x)), cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  if (d >= 6) return 'Tu as gagné beaucoup de matériel.';
  if (d > 0) return `Tu as ${matPhrase(d)} de plus${F[0] ? `, et ${F[0]}` : ''}.`;
  if (d < 0) return `Il a ${matPhrase(-d)} de plus, mais ${F[0] ?? (e >= 50 ? 'ta position vaut plus' : 'tu as du jeu en échange')}${e >= 50 && F[1] ? `, et ${F[1]}` : ''}.`;
  if (F.length) return `${cap(F[0])}${F[1] ? `, et ${F[1]}` : ''}.`;
  return e >= 50 ? 'Tu restes mieux : à toi de jouer.' : 'Tout est calme : à toi de jouer.';
}
