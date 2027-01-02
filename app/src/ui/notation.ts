/** Les coups dans un texte : les pièces en figurines, et un coup jamais coupé en fin de ligne. */
import { pieceImg, pieceSrc } from './board';
import { esc } from './dom';

const fig = (p: string) => `<img class="fi" alt="${p}" src="${pieceSrc(p.toLowerCase())}">`;
export const move = (s: string) => s.replace(/^[NBRQK]/, p => fig(p));
/** Le texte d'une leçon : les pièces en figurines, un coup jamais coupé en fin de ligne. */
export const rich = (t: string) => esc(t).replace(/(\d+\.|\d*…)?(?:([NBRQK])([a-h]?[1-8]?x?[a-h][1-8][+#]?)|([a-h](?:x[a-h])?[1-8](?:-[a-h][1-8])?[+#]?))/g, (_, n = '', p, sq, pawn) => p ? `<span class="nb">${n}${fig(p)}${sq}</span>` : n ? `<span class="nb">${n}${pawn}</span>` : pawn);
/** Un seul langage pour les coups, partout : la pièce dessinée. Agit sur du HTML déjà prêt, sans toucher aux balises. */
export const figs = (html: string) => html.replace(/<[^>]*>|(?<![A-Za-zÀ-ÿ\d])(\d+(?:\.|…\u2060?)|…\u2060?)?([NBRQK])([a-h]?[1-8]?x?[a-h][1-8][+#]?)/g, (all, n = '', p, sq) => (p ? `<span class="nb">${n}${fig(p)}${sq}</span>` : all));

/** Un coup écrit, n'importe où dans une phrase. */
export const SAN = '(?:O-O(?:-O)?|[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?)[+#]?';
/** La pièce d'un coup écrit : « …Bxe7 » donne le fou. */
export const kindOf = (san: string): string => { const c = san.replace('…', '')[0]; return c === 'O' ? 'k' : 'NBRQK'.includes(c) ? c.toLowerCase() : 'p'; };
/** Un coup en grand, le même dans toutes les bulles : son numéro en petit, sa pièce de la bonne couleur, sa case. `i` : le demi-coup, s'il est connu. */
export function grand(san: string, side: 'w' | 'b', o: { i?: number; sign?: string; old?: boolean } = {}): string {
  const s = san.replace('…', ''), k = kindOf(s);
  return `<span class="cp s-${side}${o.old ? ' old' : ''}">${o.i == null ? '' : `<small>${Math.floor(o.i / 2) + 1}${o.i % 2 ? '…' : '.'}</small>`}<img src="${pieceImg(side + k)}" alt="${k === 'p' || k === 'k' && s[0] === 'O' ? '' : k.toUpperCase()}"><b>${esc('NBRQK'.includes(s[0]) ? s.slice(1) : s)}</b>${o.sign ? `<em>${o.sign}</em>` : ''}</span>`;
}
/** Des coups qui se répondent, dans l'ordre. */
export const suite = (L: string[]): string => `<span class="cps">${L.join('<i class="cp-to" aria-hidden="true">›</i>')}</span>`;
/** Le titre d'une bulle : le coup dont elle parle y est en grand. Agit sur du HTML déjà prêt, sans toucher aux balises. */
export const titre = (html: string): string => { let done = html.includes('class="cp '); return html.replace(new RegExp(`<[^>]*>|(?<![\\wÀ-ÿ]|\\b(?:en|pion|fou|cavalier|tour|dame|roi) )(?:(\\d+)(\\.|…)|(…))?(${SAN})(?![\\wÀ-ÿ])`, 'g'), (all, n, d, dot, san) => { if (!san || done) return all; done = true; const b = d === '…' || !!dot; return grand(san, b ? 'b' : 'w', n ? { i: (+n - 1) * 2 + (b ? 1 : 0) } : {}); }); };
