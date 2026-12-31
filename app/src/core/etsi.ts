/**
 * « Et si je joue ça ? » : pendant la démonstration, je joue le coup qui me trotte dans la tête, et l'app répond. Deux cas. Le coup est interdit : on dit
 * quelle pièce est clouée, ou d'où vient l'échec. Il est permis : le moteur dit s'il tient, et la suite montre pourquoi sinon. Le verdict vient toujours
 * d'une mesure (mes chances avant et après), jamais de la phrase. Aucun modèle de langue. Logique pure.
 */
import { Chess, tryMove, type Move } from './chess';
import { does, punish, said, own, type Step } from './relecture';
import { haul } from './reason';
import type { Color } from './types';

const up = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** Le même échiquier sans mon roi : tous les coups que mes pièces feraient si rien ne le menaçait. */
function free(fen: string): Move[] {
  const me = fen.split(' ')[1] as Color, k = me === 'w' ? 'K' : 'k', p = fen.split(' '); p[0] = p[0].replace(k, '1').replace(/\d{2,}/g, d => String([...d].reduce((a, x) => a + +x, 0))); p[2] = '-';
  try { const c = new Chess(); c.load(p.join(' '), { skipValidation: true } as never); return c.moves({ verbose: true }) as Move[]; } catch { return []; }
}
/** Pourquoi ce coup est interdit, en une phrase. Vide si la pièce ne va pas là de toute façon : il n'y a rien à expliquer. */
export function forbidden(fen: string, from: string, to: string): string {
  const c = new Chess(fen), me = c.turn() as Color, he: Color = me === 'w' ? 'b' : 'w', p = c.get(from as never); if (!p || p.color !== me || (c.moves({ verbose: true }) as Move[]).some(m => m.from === from && m.to === to)) return '';
  const nm = (g: Chess, sq: string) => `${own(g.get(sq as never)!.type, false)} ${sq}`, king = c.findPiece({ type: 'k', color: me } as never)[0] as string, by = c.attackers(king as never, he) as string[];
  if (p.type === 'k') { const dx = Math.abs(from.charCodeAt(0) - to.charCodeAt(0)), dy = Math.abs(+from[1] - +to[1]); if (Math.max(dx, dy) !== 1 || c.get(to as never)?.color === me) return '';
    // le roi parti, une ligne peut s'ouvrir derrière lui : on regarde l'échiquier sans lui
    const g = new Chess(fen); g.remove(from as never); g.remove(to as never); const a = (g.attackers(to as never, he) as string[]).filter(s => s !== to); return a.length ? `Ton roi ne peut pas aller en ${to} : ${nm(c, a[0])} ${c.get(to as never) ? 'la garde' : 'y arrive'}.` : ''; }
  const m = free(fen).find(x => x.from === from && x.to === to); if (!m) return '';
  // le coup posé quand même : qui prendrait mon roi ?
  const g = new Chess(fen); g.remove(from as never); if (m.flags.includes('e')) g.remove(`${to[0]}${from[1]}` as never); g.remove(to as never); g.put({ type: p.type, color: me } as never, to as never);
  const hit = g.attackers(king as never, he) as string[], open = hit.find(s => !by.includes(s)), still = hit.find(s => by.includes(s)), f = 'rq'.includes(p.type);
  if (open) return `${up(own(p.type, true))} est cloué${f ? 'e' : ''} : ${f ? 'si elle' : 's\'il'} bouge, ${nm(c, open)} prend ton roi.`;
  return still ? `Tu es en échec : ${nm(c, still)} attaque toujours ton roi après ce coup.` : '';
}

export type Verdict = 'mat' | 'bien' | 'pareil' | 'pire';
/** Ce que vaut mon idée, et la suite qui le montre. `w0`, `w1` : mes chances avec le meilleur coup, puis avec le mien. `origin` : la position avant mon erreur. */
export interface Idea { verdict: Verdict; lead: string; text: string; steps: Step[]; key: number }
/** En dessous, deux coups se valent ; le calcul d'un téléphone bouge d'autant. */
const SAME = 6;
export function judge(fen: string, m: Move, reply: string[], w0: number, w1: number, origin = fen): Idea {
  const c = new Chess(fen); tryMove(c, m.san); const he: Color = m.color === 'w' ? 'b' : 'w', f = c.fen(), S = said(m.san, m.color);
  if (c.isCheckmate()) return { verdict: 'mat', lead: `${S} : c'est mat`, text: '', steps: [], key: -1 };
  if (c.isGameOver()) return { verdict: 'bien', lead: `${S} : nulle`, text: 'La partie s\'arrête là.', steps: [], key: -1 };
  // une punition lointaine n'est pas sûre : sur 200 idées relues à fond, presque toutes les phrases fausses venaient de là. On s'arrête à son 2e coup
  const Q = punish(fen, m.san, reply), near = Q.key >= 0 && Q.key <= 2, P = near ? Q : { steps: Q.steps.slice(0, 1), key: -1, end: '', calm: undefined }, r = reply[0] ? tryMove(new Chess(f), { from: reply[0].slice(0, 2), to: reply[0].slice(2, 4), promotion: reply[0][4] ?? 'q' }) : null;
  const verdict: Verdict = w0 - w1 >= SAME ? 'pire' : w1 >= 45 ? 'bien' : 'pareil', pc = Math.round, mate = near && /mat/.test(P.end);
  const lead = verdict === 'bien' ? `${S} : ça tient` : verdict === 'pareil' ? `${S} : pas mieux` : `${S} : c'est pire`;
  // un seul compte, depuis la position d'avant mon erreur : il m'avait peut-être déjà donné ou pris quelque chose
  const here = near ? /Tu perds ([^.]*)\./.exec(P.end)?.[1] ?? '' : '', all = here && P.calm && origin !== fen ? haul(origin, P.calm, he) : here;
  const text = [r ? answer(f, r, reply[1]) : '', verdict !== 'bien' && P.key === 2 ? `Puis ${said(P.steps[2].san, he)} ${P.steps[2].text.replace(/^Il /, '')}` : '',
    mate ? 'C\'est mat.' : verdict === 'bien' ? '' : all && all === here ? `Tu perds ${all}.` : all ? `En tout, tu as perdu ${all}.` : verdict === 'pareil' ? `Tu restes à ${pc(w1)} %.` : `Tu passes de ${pc(w0)} à ${pc(w1)} %.`].filter(Boolean).join(' ').replace('fait mat. C\'est mat.', 'fait mat.');
  return { verdict, lead, text, steps: P.steps, key: P.key };
}
/** Sa réponse, et ce qu'elle fait. Si je reprends sa pièce, ce qu'elle attaquait ne compte pas. */
function answer(fen: string, r: Move, next?: string): string {
  const back = !!next && next.slice(2, 4) === r.to && !!r.captured, d = back ? `prend ${own(r.captured!, true)} ${r.to}, et tu reprends` : does(fen, r, false).replace(/^(prend ta? ?\S* ?(?:cavalier|fou|tour|dame)[^,]*?) et attaque ton pion.*$/, '$1'); return `Il répond ${said(r.san, r.color)}${d ? ` : il ${d}` : ''}.`;
}
