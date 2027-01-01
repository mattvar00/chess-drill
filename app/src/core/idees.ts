/**
 * Les idées que je rate souvent, reconnues sur l'échiquier et pas dans une liste de positions : le Némésis peut donc me les retendre dans des
 * parties toujours nouvelles. Quatre réflexes (ce que je joue sans regarder) et trois plans (ce que je ne vois pas), trouvés dans mes 488 rapides
 * et passés par un second avis (nemesis/idees/). Le moteur confirme chaque cas : perte, réponse, et cause. Logique pure.
 */
import { Chess, tryMove, uciToObj, type Move } from './chess';
import type { BotRec } from './torpille';
import type { Color } from './types';

export type IdeeId = 'garde' | 'fou' | 'dame' | 'centre' | 'pousser' | 'chasser' | 'sauter';
/** `nom` : ce que c'est, en quelques mots ; `regle` : la question à se poser ; `poids` : ce que l'idée me coûte dans mes parties, par rapport à la première. */
export interface Idee { id: IdeeId; nom: string; /** Son dessin. */ piece: string; regle: string; poids: number; plan?: true }
export const IDEES: Idee[] = [
  { id: 'garde', nom: 'La pièce qui gardait', piece: 'r', regle: 'Avant de bouger une pièce, demande-toi ce qu\'elle gardait.', poids: 1 },
  { id: 'fou', nom: 'Le fou attaqué', piece: 'b', regle: 'Son cavalier attaque ton fou : bouge-le ou échange-le d\'abord.', poids: .9 },
  { id: 'dame', nom: 'La dame et le cavalier', piece: 'q', regle: 'Avant de poser ta dame, cherche la case d\'où un cavalier l\'attaquerait.', poids: .9 },
  { id: 'centre', nom: 'Le pion au centre', piece: 'p', regle: 'Avant de pousser au centre : s\'il prend ce pion, peux-tu le reprendre ?', poids: .6 },
  { id: 'pousser', nom: 'Pousser à temps', piece: 'p', regle: 'Rien en prise ? Regarde si ton pion central peut avancer avant d\'être bloqué.', poids: .3, plan: true },
  { id: 'chasser', nom: 'Chasser sa pièce', piece: 'p', regle: 'Une pièce à portée de ton pion a ou b : regarde si tu peux la chasser.', poids: .3, plan: true },
  { id: 'sauter', nom: 'Sauter au centre', piece: 'n', regle: 'Ton cavalier peut-il sauter au centre en attaquant sa dame ou son fou ?', poids: .3, plan: true },
];
export const ideeOf = (id: string): Idee | undefined => IDEES.find(x => x.id === id);

type Sq = Parameters<Chess['get']>[0];
const at = (c: Chess, s: string) => c.get(s as Sq), hits = (c: Chess, from: string, to: string, by: Color) => (c.attackers(to as Sq, by) as string[]).includes(from), other = (s: Color): Color => (s === 'w' ? 'b' : 'w');
const after = (fen: string, uci: string): { c: Chess; m: Move } | null => { const c = new Chess(fen), m = tryMove(c, uciToObj(uci)); return m ? { c, m } : null; };

/** Le réflexe derrière une erreur : mon coup, et la réponse qui le punit. Ne dit pas que c'est une erreur : ça, c'est au moteur. */
export function reflexOf(fen: string, uci: string, reply: string): IdeeId | null { const x = after(fen, uci); if (!x) return null; const y = after(x.c.fen(), reply); return y ? read(new Chess(fen), x.c, x.m, y.c, y.m) : null; }
function read(b: Chess, c: Chess, m: Move, d: Chess, r: Move): IdeeId | null {
  const me = m.color as Color, he = other(me);
  // mon fou était déjà attaqué par ce cavalier, je joue ailleurs, il le prend
  if (r.piece === 'n' && r.captured === 'b' && r.to !== m.to && at(b, r.to)?.type === 'b' && hits(b, r.from, r.to, he)) return 'fou';
  // la pièce jouée gardait cette case, elle ne la garde plus
  if (r.captured && r.to !== m.to && hits(b, m.from, r.to, me) && !hits(c, m.to, r.to, me)) return 'garde';
  if (m.piece === 'q' && r.piece === 'n' && !r.captured && hits(d, r.to, m.to, he)) return 'dame';
  if (m.piece === 'p' && !m.captured && 'de'.includes(m.to[0]) && r.captured === 'p' && r.to === m.to && (!d.moves({ verbose: true }).some(x => x.to === m.to) || (c.attackers(m.to, he) as string[]).length > (c.attackers(m.to, me) as string[]).length)) return 'centre';
  return null;
}
/** Ce coup peut-il tomber dans un de mes réflexes ? Lu sans moteur, pour ne lui demander que les coups qui en valent la peine. */
export function mayReflex(fen: string, uci: string): boolean { const x = after(fen, uci); if (!x) return false; const b = new Chess(fen);
  return x.c.moves({ verbose: true }).some(r => { if (!(r.captured || (x.m.piece === 'q' && r.piece === 'n'))) return false; const d = new Chess(x.c.fen()), y = tryMove(d, { from: r.from, to: r.to, promotion: r.promotion }); return !!y && read(b, x.c, x.m, d, y) !== null; }); }

const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
/** Une pièce de ce camp est-elle en prise : attaquée par moins cher qu'elle, ou sans défense ? */
const loose = (c: Chess, side: Color) => c.board().flat().some(x => x && x.color === side && x.type !== 'k' && (c.attackers(x.square, other(side)) as string[]).some(s => V[at(c, s)!.type] < V[x.type] || !(c.attackers(x.square, side) as string[]).length));
/** Le plan derrière un bon coup. Une question à se poser, pas un coup à jouer les yeux fermés : le moteur dit s'il est bon ici. */
export function planOf(fen: string, uci: string): IdeeId | null {
  const x = after(fen, uci); if (!x || x.m.captured || x.m.san.includes('+')) return null; const { c, m } = x, me = m.color as Color, he = other(me), by = c.attackers(m.to as Sq, he) as string[], mine = c.attackers(m.to as Sq, me) as string[];
  const safe = !by.length || (mine.length > 0 && by.every(s => V[at(c, s)!.type] >= V[m.piece])), prey = (types: string) => c.board().flat().some(z => z && z.color === he && types.includes(z.type) && hits(c, m.to, z.square, me));
  if (m.piece === 'p' && 'ab'.includes(m.to[0])) return safe && prey('nbrq') ? 'chasser' : null;
  if (m.piece === 'n' && ('de'.includes(m.to[0]) && m.to[1] === (me === 'w' ? '5' : '4'))) return safe && prey('qb') ? 'sauter' : null;
  if (m.piece === 'p' && 'de'.includes(m.to[0]) && safe && !loose(new Chess(fen), me)) { const q = m.to, b = new Chess(fen);
    // il viendrait se poser sur cette case, ou sa poussée la contrôlerait : demain il serait trop tard
    const f = b.fen().split(' '); f[1] = he; f[3] = '-'; let g: Chess; try { g = new Chess(f.join(' ')); } catch { return null; }
    return g.moves({ verbose: true }).some(z => z.to === q || (z.piece === 'p' && !z.captured && Math.abs(z.to.charCodeAt(0) - q.charCodeAt(0)) === 1 && +z.to[1] - +q[1] === (me === 'w' ? 1 : -1))) ? 'pousser' : null; }
  return null;
}

type P = { uci: string; p: number }; type W = { uci: string; w: number };
/** Une idée qui m'attend ici : laquelle, le coup fautif le plus probable, et la chance que j'y tombe. */
export interface Vise { id: IdeeId; san: string; p: number; loss: number }
/** Un coup que je joue vraiment. */
export const REAL = .12;
/** Une vraie erreur ; un bon coup ; l'avance qu'un plan doit avoir sur tout autre coup. */
const MISS = 8, GOOD = 5, CLEAR = 5;
/** La réponse est-elle la vraie cause ? Sans elle (ni une autre du même genre), la moitié de la perte au moins disparaît. */
export function cause(fen: string, uci: string, top: number, replies: W[]): { id: IdeeId; loss: number } | null {
  const first = replies[0]; if (!first) return null; const loss = top - first.w; if (loss < MISS) return null; const id = reflexOf(fen, uci, first.uci); if (!id) return null;
  const rest = replies.find(r => reflexOf(fen, uci, r.uci) !== id); return !rest || rest.w - first.w >= loss / 2 ? { id, loss } : null;
}
/**
 * Ce qui m'attend dans une position. `h` : ce que ma copie jouerait ; `L` : les meilleurs coups et mes chances après ; `replies` : ses réponses à un
 * coup, la pire pour moi d'abord. Un plan compte quand il est nettement le seul bon coup et que je ne le vois pas.
 */
export async function look(fen: string, h: P[], L: W[], replies: (fen: string) => Promise<W[] | null>): Promise<Vise | null> {
  if (!L.length) return null; const S = [...L].sort((a, b) => b.w - a.w), top = S[0].w, W0 = new Map(S.map(l => [l.uci, l.w])), by = new Map<IdeeId, Vise>();
  for (const x of [...h].sort((a, b) => b.p - a.p).filter(x => x.p >= REAL && top - (W0.get(x.uci) ?? -99) >= GOOD && mayReflex(fen, x.uci)).slice(0, 2)) {
    const g = after(fen, x.uci)!, R = await replies(g.c.fen()), c = R && cause(fen, x.uci, top, R); if (!c) continue; const old = by.get(c.id); if (old) old.p += x.p; else by.set(c.id, { id: c.id, san: g.m.san, p: x.p, loss: c.loss }); }
  const plan = planOf(fen, S[0].uci), next = S.find(l => planOf(fen, l.uci) !== plan); if (plan && next && top - next.w >= CLEAR) { const bad = [...h].sort((a, b) => b.p - a.p).find(x => planOf(fen, x.uci) !== plan), p = 1 - h.filter(x => planOf(fen, x.uci) === plan).reduce((a, x) => a + x.p, 0), m = bad && after(fen, bad.uci); if (m && p >= .4 && !by.size) by.set(plan, { id: plan, san: m.m.san, p, loss: top - next.w }); }
  return [...by.values()].sort((a, b) => b.p * ideeOf(b.id)!.poids - a.p * ideeOf(a.id)!.poids)[0] ?? null;
}
/** Une rencontre : où, le coup fautif attendu ou joué, la chance que j'y tombe d'après ma copie (0 : elle ne l'attendait pas), et si j'y suis tombé. */
export interface Croise { id: IdeeId; i: number; san: string; p: number; fell: boolean }
/** Combien de fois une idée m'attendait, et combien de fois je l'ai évitée. */
export const bilan = (id: string, recs: BotRec[]): { n: number; ok: number } => { const L = croises(id, recs).filter(x => x.p > 0); return { n: L.length, ok: L.filter(x => !x.fell).length }; };
export const croises = (id: string, recs: BotRec[]) => recs.flatMap(r => (r.idees ?? []).filter(x => x.id === id).map(x => ({ ...x, t: r.t }))).sort((a, b) => b.t - a.t || b.i - a.i);
/** L'envie du Némésis de me tendre cette idée, en points de chances. Évitée deux fois de suite, elle laisse la place aux autres sans disparaître. */
export const BONUS = 20;
export function envie(v: Vise | null, recs: BotRec[] = []): number { if (!v) return 0; const C = croises(v.id, recs); return BONUS * ideeOf(v.id)!.poids * v.p * (C[0]?.fell ? 1.2 : C[1] && !C[0].fell && !C[1].fell ? .5 : 1); }
