/**
 * La bulle d'une erreur : une phrase qui dit l'essentiel, puis une phrase par raison. `ranger` donne à « Montre-moi » les suites de coups que ces phrases racontent.
 * Rien n'est réécrit sur le fond : les phrases de `core/verifie.ts` sont prouvées, ici on les dit avec des mots. Une phrase inconnue reste une phrase.
 */
import { esc } from './dom';
import { kindOf, SAN as COUP } from './notation';
type Color = 'w' | 'b';

const SAN = `…?${COUP}`, up = (t: string) => (/^[a-h]x?[a-h]?[1-8]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1)), dot = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`);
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
/** Un coup dit avec des mots : « son fou vient en h5 » ; `mine` : « ton pion prend en f5 ». */
const NOM: Record<string, string> = { k: 'son roi', q: 'sa dame', r: 'sa tour', b: 'son fou', n: 'son cavalier', p: 'son pion' };
export function dit(san: string, mine = false): string { const s = san.replace('…', ''), k = kindOf(s); if (s[0] === 'O') return mine ? 'tu roques' : 'il roque'; const sq = /([a-h][1-8])(?:=[NBRQ])?[+#]?$/.exec(s)![1]; return `${mine ? NOM[k].replace('s', 't') : NOM[k]} ${s.includes('x') ? 'prend' : k === 'p' ? 'avance' : 'vient'} en ${sq}`; }
/** L'explication en phrases : le titre dit l'essentiel, puis une phrase par raison. Les coups de l'adversaire y sont en gras, avec des mots ; « Montre-moi » les joue. */
export function phrases(lines: string[]): { lead: string; rest: string[] } {
  const B = (t: string) => `<b>${t}</b>`, at = (t: string) => t.replace(/^[a-zà-ÿ]/, x => x.toUpperCase()).replace(/^<b>[a-z]/, x => x.toUpperCase().replace('B>', 'b>')), low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  /** Une suite de coups à lui, chacun avec ce qu'il fait. */
  const his = (t: string) => esc(t).replace(new RegExp(`(^|puis )(${SAN})(?: suit, et | (prend t(?:on|a) [a-zé]+(?: [a-h][1-8])?)| (?=[a-zé])|(?=[,.]|$))`, 'g'), (all: string, a: string, san: string, takes?: string) => a + (takes ? B(`${NOM[kindOf(san)]} ${takes}`) : `${B(dit(san))}${/\+$/.test(san) && !/ $/.test(all) ? ' avec échec' : ''}${/ $/.test(all) ? ' et ' : ''}`));
  const out: string[] = []; let reply = '', head = '', back = false, x: RegExpExecArray | null;
  for (const l of lines.flatMap(t => t.replace('chasse ton roi, qui ne pourra plus roquer', 'tu ne pourras plus roquer').split(/(?<=[.?]) (?=(?:Tu perds|Il te mate) )/))) {
    if ((x = new RegExp(`^Il répond (${SAN})(?: : (.+))?\\.$`).exec(l))) { const w = x[2]?.replace(/^il /, ''); reply = at(his(w ? `${x[1]} ${w}` : x[1])); if (/^c&#39;est mat|^c'est mat/.test(w ?? '')) { head = `${reply}.`; reply = ''; } }
    else if ((x = /^(Tu reprends avec|Avec) (.+?) \? (.+)$/.exec(l))) { back = true; const san = new RegExp(`^${SAN}`).test(x[3]); out.push(`${x[1] === 'Avec' ? 'Avec' : 'Si tu reprends avec'} ${esc(x[2])}, ${san ? his(x[3]) : esc(low(x[3]))}`); }
    else if ((x = /^(Si tu reprends,|Puis|Plus loin,) (.+)$/.exec(l))) { if (x[1][0] === 'S') back = true; out.push(`${x[1]} ${his(x[2])}`); }
    else if (!head && (x = /^Ta position baisse : (\d+) % avant, (\d+) % après\.$/.exec(l))) head = `Ta position baisse : tu passes de ${x[1]} à ${x[2]} %.`;
    else if (!head && /^(Tu perds|Au bout de la suite, tu perds|Il te mate|Tu avais mieux|Reprendre ne suffit pas)\b[^.]*\.$/.test(l)) head = esc(l);
    else if (/^Sinon, tu perds /.test(l)) { const n = out.filter(t => /^(Si tu reprends avec|Avec)/.test(t)).length; if (n < 2 && !out.some(t => t.includes(l.slice(7)))) out.push(esc(l)); }
    else out.push(...l.split(/(?<=[^.…]\.) (?=[A-ZÀ-Ý…])/).map(esc));
  }
  if (!head) { head = reply ? `${reply}${back ? ', et reprendre ne marche pas' : ''}.` : out.shift() ?? ''; reply = ''; }
  return { lead: head.replace(/<\/?b>/g, ''), rest: reply ? [`${reply}.`, ...out] : out };
}
