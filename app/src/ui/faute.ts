/**
 * La bulle d'une erreur : une phrase accroche (ce que je perds), puis une ligne par raison, avec la pièce dont on parle.
 * Rien n'est réécrit sur le fond : les phrases de `core/verifie.ts` sont prouvées, ici on les range. Une phrase inconnue reste une phrase.
 */
type Color = 'w' | 'b';
import { pieceImg } from './board';
import { esc } from './dom';

const SAN = '…?(?:O-O(?:-O)?|[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?)[+#]?', KIND: Record<string, string> = { pion: 'p', cavalier: 'n', fou: 'b', tour: 'r', dame: 'q', roi: 'k' };
const up = (t: string) => (/^[a-h]x?[a-h]?[1-8]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1)), dot = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
/** La pièce d'un coup écrit : « …Bxe7 » donne le fou. */
const kindOf = (san: string) => { const c = san.replace('…', '')[0]; return c === 'O' ? 'k' : 'NBRQK'.includes(c) ? c.toLowerCase() : 'p'; };
/** Ce qui fait mal, en rouge : une seule fois par texte, sinon plus rien ne ressort. */
const PAIN = /tu perds [^.,;:]+|tu finis par y laisser [^.,;:]+|tu n'as plus de pièce|tu tombes à \d+ %|(?:ne pourra plus|ne peut plus|n'a plus le droit de) roquer|(?:prend|gagne) ta (?:dame|tour)(?: [a-h][1-8])?|te mate[^.]*|c'est mat|(?:prend|gagne) ton (?:fou|cavalier)(?: [a-h][1-8])?/i;
export const hot = (t: string): string => { const x = PAIN.exec(t); return x ? `${esc(t.slice(0, x.index))}<b class="ft-x">${esc(x[0])}</b>${esc(t.slice(x.index + x[0].length))}` : esc(t); };
const tile = (k: string) => `<span class="ft-t"><img src="${pieceImg(k)}" alt=""></span>`;

/** Sur un petit écran, il ne reste de cette ligne que le coup. */
const small = (t: string): string => { const x = new RegExp(`^(.*, )(${SAN})( .*)$`).exec(t); return x ? `<i>${esc(x[1])}</i>${esc(x[2])}<i>${esc(x[3])}</i>` : `<i>${esc(t)}</i>`; };

interface Row { k: string; b: string; s?: string }
export interface Faute { /** Sa réponse. */ reply: string; head: string; rows: Row[]; rest: string[] }

/** Range les phrases d'une explication. `me` : mon camp. */
export function ranger(lines: string[], me: Color): Faute {
  const he = me === 'w' ? 'b' : 'w', F: Faute = { reply: '', head: '', rows: [], rest: [] }, red = (t: string) => `<span class="ft-x">${esc(t)}</span>`; let x: RegExpExecArray | null, mine = '', back = false; const late: string[] = [];
  const title = (h: string) => { if (F.head) return false; F.head = h; return true; };
  const answer = (piece: string, t: string): Row => { const a = `Avec ${piece}`; let y: RegExpExecArray | null;
    if ((y = new RegExp(`^(${SAN}) suit, et (tu perds .+)$`).exec(t))) return { k: '', b: red(up(y[2])), s: `${a}, ${y[1]} suit.` };
    if ((y = new RegExp(`^(${SAN}) chasse ton roi, qui ne pourra plus roquer$`).exec(t))) return { k: '', b: red('Tu ne pourras plus roquer'), s: `${a}, ${y[1]} le chasse.` };
    return { k: '', b: /^tu tombes/i.test(t) ? red(up(t)) : hot(up(t)), s: `${a}.` }; };
  for (const l of lines.flatMap(t => t.split(/(?<=[.?]) (?=(?:Tu perds|Il te mate) )/))) {
    if ((x = new RegExp(`^Il répond (${SAN})(?: : (.+))?\\.$`).exec(l))) { F.reply = x[1]; if (x[2] && /^c'est mat$/.test(x[2])) title(red('C\'est mat')); else if (x[2]) F.rows.push({ k: he + kindOf(x[1]), b: esc(dot(up(x[2]))) }); }
    else if ((x = /^(Tu reprends avec|Avec) (.+?) \? (.+)\.$/.exec(l))) { const p = x[2] === 'l\'autre' ? mine : KIND[x[2].split(' ')[1]] ?? 'p'; mine = p; back = true; F.rows.push({ ...answer(x[2], x[3]), k: me + p }); }
    else if (/^(Si tu reprends|Puis|Plus loin), /.test(l) || /^Puis /.test(l)) { const m = new RegExp(`(?:^|[ ,])(${SAN})`).exec(l); if (/^Si/.test(l)) back = true; F.rows.push({ k: he + kindOf(m?.[1] ?? ''), b: /^Si/.test(l) ? hot(l) : esc(l) }); }
    else if (/^Sinon, tu perds /.test(l)) late.push(l);
    else if ((x = /^Ta position baisse : (\d+) % avant, (\d+) % après\.$/.exec(l))) { if (!title(`Ta position baisse <em class="ft-x">${x[1]} → ${x[2]} %</em>`)) F.rest.push(l); }
    else if (/^(Tu perds|Au bout de la suite, tu perds|Il te mate) [^.]+\.$/.test(l)) { if (!title(red(l.slice(0, -1)))) F.rest.push(l); }
    else if (/^(Tu avais mieux|Reprendre ne suffit pas)\b/.test(l)) { if (!title(esc(l.slice(0, -1)))) F.rest.push(l); }
    else F.rest.push(l);
  }
  if (!F.head && back) F.head = 'Reprendre ne marche pas';
  // la même perte, déjà dite sur une reprise : pas deux fois
  F.rest.push(...late.filter(l => !F.rows.some(r => r.b.toLowerCase().includes(`>${l.slice(7, -1)}<`)))); return F;
}
/** Le titre de la bulle : le signe de l'erreur, mon coup, sa réponse. `coup` est déjà échappé. */
export const fauteLead = (coup: string, cls: string, sign: string, label: string, F: Faute): string => `<span class="ft-h"><span class="cls c-${cls}"><i role="img" aria-label="${label}">${sign}</i></span><span><b>${coup}</b>${F.reply ? `, il répond <b>${esc(F.reply)}</b>` : ''}</span></span>`;
/** Le corps : ce qui accroche, puis les raisons. */
export function fauteBody(F: Faute): string {
  const one = !F.head, rest = F.rest.flatMap(t => t.split(/(?<=[^.…]\.) (?=[A-ZÀ-Ý…])/)); let said = !one; const first = one && !rest.some(t => PAIN.test(t)) ? new RegExp(SAN) : null;
  return `${F.head ? `<strong class="ft-b">${F.head}</strong>` : ''}${F.rows.length ? `<span class="ft-l">${F.rows.map(r => `<span class="ft-r">${tile(r.k)}<span>${r.s ? `<b class="ft-k">${r.b}</b><small>${small(r.s)}</small>` : r.b}</span></span>`).join('')}</span>` : ''}${rest.map((t, i) => { const h = said && !/^Sinon/.test(t) ? esc(t) : hot(t); if (h.includes('ft-x')) said = true; return `<span class="ft-p">${first && !i ? h.replace(first, '<b>$&</b>') : h}</span>`; }).join('')}`;
}
