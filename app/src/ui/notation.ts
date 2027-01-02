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
const NOMS: Record<string, string> = { k: 'roi', q: 'dame', r: 'tour', b: 'fou', n: 'cavalier', p: 'pion' };
/** Un coup dit comme on le dit à voix haute : « fou e7 », « pion prend f5 », « petit roque ». */
export function mots(san: string): string { const s = san.replace('…', ''); if (s[0] === 'O') return /^O-O-O/.test(s) ? 'grand roque' : 'petit roque'; const q = /([a-h][1-8])(?:=([NBRQ]))?[+#]?$/.exec(s)!; return `${NOMS[kindOf(s)]} ${s.includes('x') ? 'prend ' : ''}${q[1]}${q[2] ? ` et devient ${NOMS[q[2].toLowerCase()]}` : ''}`; }
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), AVANT = '(?<![\\wÀ-ÿ]|(?:en|pion|fou|cavalier|tour|dame|roi|case|sur|et) )';
/** Les coups d'une phrase de bulle, dits avec des mots. Une case seule (« d5 ») reste une case. Agit sur du HTML déjà prêt, sans toucher aux balises. */
export const enMots = (html: string): string => html.replace(new RegExp(`<[^>]*>|(?<![\\wÀ-ÿ])(\\d+\\.|\\d*…)?\\u2060?(${SAN})(?![\\wÀ-ÿ])`, 'g'), (all, n, san, at: number) => (!san || !n && /^[a-h][1-8]$/.test(san) ? all : /(^|[.!?>]\s*)$/.test(html.slice(0, at)) && !/<b>$/.test(html.slice(0, at)) ? cap(mots(san)) : mots(san)));
/** Le sceau du verdict : la seule couleur d'une bulle. Les mêmes que sur l'échiquier. */
export const sceau = (cls: 'ok' | 'bad' | 'inacc' | 'mistake' | 'blunder', text = cls === 'ok' ? '✓' : '✕'): string => `<i class="sc mvb-${cls}" aria-hidden="true">${text}</i>`;
/** Le titre d'une bulle : le coup dont elle parle, en gras, puis ce qu'il vaut. Agit sur du HTML déjà prêt, sans toucher aux balises. */
export const titre = (html: string): string => { let done = html.includes('<b class="cp"'); return html.replace(new RegExp(`<[^>]*>|${AVANT}(?:\\d+(?:\\.|…)|…)?(${SAN})(?![\\wÀ-ÿ])(?: :)?([^<]*(?:<em>[^<]*</em>)?)`, 'g'), (all, san, after, at: number) => { if (!san || done) return all; done = true; const first = !html.slice(0, at).replace(/<i class="sc.*?<\/i>|<[^>]*>/g, '').trim(); return `<b class="cp" data-san="${san.replace('…', '')}">${first ? cap(mots(san)) : mots(san)}</b>${after.trim() ? `<span class="vd">${after}</span>` : ''}`; }); };
