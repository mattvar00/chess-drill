/** Les coups dans un texte : les pièces en figurines, et un coup jamais coupé en fin de ligne. */
import { pieceSrc } from './board';
import { esc } from './dom';

const fig = (p: string) => `<img class="fi" alt="${p}" src="${pieceSrc(p.toLowerCase())}">`;
export const move = (s: string) => s.replace(/^[NBRQK]/, p => fig(p));
/** Le texte d'une leçon : les pièces en figurines, un coup jamais coupé en fin de ligne. */
export const rich = (t: string) => esc(t).replace(/(\d+\.|\d*…)?(?:([NBRQK])([a-h]?[1-8]?x?[a-h][1-8][+#]?)|([a-h](?:x[a-h])?[1-8](?:-[a-h][1-8])?[+#]?))/g, (_, n = '', p, sq, pawn) => p ? `<span class="nb">${n}${fig(p)}${sq}</span>` : n ? `<span class="nb">${n}${pawn}</span>` : pawn);
/** Un seul langage pour les coups, partout : la pièce dessinée. Agit sur du HTML déjà prêt, sans toucher aux balises. */
export const figs = (html: string) => html.replace(/<[^>]*>|(^|[^A-Za-zÀ-ÿ\d])(\d+(?:\.|…\u2060?)|…\u2060?)?([NBRQK])([a-h]?[1-8]?x?[a-h][1-8][+#]?)/g, (all, b, n = '', p, sq) => (p ? `${b}<span class="nb">${n}${fig(p)}${sq}</span>` : all));
