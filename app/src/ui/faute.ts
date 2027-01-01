/**
 * La bulle d'une erreur : mon coup et sa réponse en grand, ce que je perds, puis une ligne par raison, ses coups dans l'ordre et ce qu'ils font.
 * Rien n'est réécrit sur le fond : les phrases de `core/verifie.ts` sont prouvées, ici on les range. Une phrase inconnue reste une phrase.
 */
import { esc } from './dom';
import { grand, SAN as COUP, suite } from './notation';
type Color = 'w' | 'b';

const SAN = `…?${COUP}`, up = (t: string) => (/^[a-h]x?[a-h]?[1-8]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1)), dot = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/** Ce qui fait mal, en gras : une seule fois par texte, sinon plus rien ne ressort. */
const PAIN = /tu perds [^.,;:]+|tu finis par y laisser [^.,;:]+|tu n'as plus de pièce|tu tombes à \d+ %|(?:ne pourra plus|ne peut plus|n'a plus le droit de) roquer|(?:prend|gagne) ta (?:dame|tour)(?: [a-h][1-8])?|te mate[^.]*|c'est mat|(?:prend|gagne) ton (?:fou|cavalier)(?: [a-h][1-8])?/i;
export const hot = (t: string): string => { const x = PAIN.exec(t); return x ? `${esc(t.slice(0, x.index))}<b>${esc(x[0])}</b>${esc(t.slice(x.index + x[0].length))}` : esc(t); };

/** Le coup fautif : son demi-coup, et mes reprises essayées, dans l'ordre où la phrase en parle. */
export interface Coup { i: number; san: string; sign?: string; tried?: string[] }
/** Une raison : les coups (`i` connu ou non), et ce qui arrive au bout. */
export interface Row { moves: { san: string; side: Color; i?: number }[]; text: string }
export interface Faute { /** Sa réponse. */ reply: string; head: string; /** La mesure, à droite du titre. */ num: string; rows: Row[]; rest: string[] }

/** Range les phrases d'une explication. `me` : mon camp. */
export function ranger(lines: string[], me: Color, c: Coup): Faute {
  const he: Color = me === 'w' ? 'b' : 'w', F: Faute = { reply: '', head: '', num: '', rows: [], rest: [] }, T = c.tried ?? [], late: string[] = []; let x: RegExpExecArray | null, k = 0, back = false;
  const title = (h: string, num = '') => { if (F.head) return false; F.head = h; F.num = num; return true; };
  /** « Bxe7 suit, et tu perds la qualité » : le coup d'un côté, ce qu'il fait de l'autre. */
  const cut = (t: string): { san: string; text: string } => { let y: RegExpExecArray | null;
    if ((y = new RegExp(`^(${SAN}) suit, et (tu perds .+)$`).exec(t))) return { san: y[1], text: up(y[2]) };
    if ((y = new RegExp(`^(${SAN}) chasse ton roi, qui ne pourra plus roquer$`).exec(t))) return { san: y[1], text: 'Tu ne pourras plus roquer' };
    if ((y = new RegExp(`^(${SAN}) fait mat$`).exec(t))) return { san: y[1], text: 'C\'est mat' };
    if ((y = new RegExp(`^(${SAN}), (puis .+)$`).exec(t))) return { san: y[1], text: up(y[2]) };
    if ((y = new RegExp(`^(${SAN}) (.+)$`).exec(t))) return { san: y[1], text: `Il ${y[2]}` };
    return { san: '', text: up(t) }; };
  for (const l of lines.flatMap(t => t.split(/(?<=[.?]) (?=(?:Tu perds|Il te mate) )/))) {
    if ((x = new RegExp(`^Il répond (${SAN})(?: : (.+))?\\.$`).exec(l))) { F.reply = x[1]; if (x[2] && /^c'est mat$/.test(x[2])) title('C\'est mat'); else if (x[2]) F.rows.push({ moves: [], text: dot(up(x[2])) }); }
    else if ((x = /^(?:Tu reprends avec|Avec) (.+?) \? (.+)\.$/.exec(l))) { const y = cut(x[2]), mine = T[k++]; back = true; F.rows.push({ moves: [...(mine ? [{ san: mine, side: me, i: c.i + 2 }] : []), ...(y.san ? [{ san: y.san, side: he, i: c.i + 3 }] : [])], text: mine ? y.text : `Avec ${x[1]} : ${y.text}` }); }
    else if ((x = /^(Si tu reprends|Puis|Plus loin)(?:,| (?=…?[A-Za-z]*\d|…?[NBRQKO])) ?(.+)\.$/.exec(l))) { const y = cut(x[2]), si = x[1] === 'Si tu reprends', one = si && T.length === 1; if (si) back = true;
      F.rows.push({ moves: y.san ? [...(one ? [{ san: T[0], side: me, i: c.i + 2 }] : []), { san: y.san, side: he, ...(x[1] === 'Plus loin' ? {} : { i: c.i + 3 }) }] : [], text: one || !y.san ? (y.san ? y.text : l) : `${x[1] === 'Puis' ? '' : `${x[1]}, `}${x[1] === 'Puis' ? y.text : y.text.charAt(0).toLowerCase() + y.text.slice(1)}` }); }
    else if (/^Sinon, tu perds /.test(l)) late.push(l);
    else if ((x = /^Ta position baisse : (\d+) % avant, (\d+) % après\.$/.exec(l))) { if (!title('Ta position baisse', `${x[1]} → ${x[2]} %`)) F.rest.push(l); }
    else if (/^(Tu perds|Au bout de la suite, tu perds|Il te mate|Tu avais mieux|Reprendre ne suffit pas)\b[^.]*\.$/.test(l)) { if (!title(l.slice(0, -1))) F.rest.push(l); }
    else F.rest.push(l);
  }
  if (!F.head && back) F.head = 'Reprendre ne marche pas';
  // deux reprises suffisent à répondre ; et la même perte, déjà dite sur une reprise, ne se dit pas deux fois
  if (F.rows.filter(r => r.moves.length).length < 2) F.rest.push(...late.filter(l => !F.rows.some(r => r.text.toLowerCase() === l.slice(7, -1)))); return F;
}
/** Le titre de la bulle : mon coup, et ce qu'il répond. */
export const fauteLead = (c: Coup, me: Color, F: Faute): string => suite([grand(c.san, me, { i: c.i, sign: c.sign }), ...(F.reply ? [grand(F.reply, me === 'w' ? 'b' : 'w', { i: c.i + 1 })] : [])]);
/** Le corps : ce que je perds, puis les raisons. */
export function fauteBody(F: Faute): string {
  const one = !F.head, rest = F.rest.flatMap(t => t.split(/(?<=[^.…]\.) (?=[A-ZÀ-Ý…])/)); let said = !one;
  return `${F.head ? `<strong class="ft-b">${esc(F.head)}${F.num ? `<em>${F.num}</em>` : ''}</strong>` : ''}${F.rows.map(r => `<span class="ft-r">${r.moves.length ? suite(r.moves.map(m => grand(m.san, m.side, { i: m.i }))) : ''}<span>${esc(r.text)}</span></span>`).join('')}${rest.map(t => { const h = said && !/^Sinon/.test(t) ? esc(t) : hot(t); if (h.includes('<b>')) said = true; return `<span class="ft-p">${h}</span>`; }).join('')}`;
}
