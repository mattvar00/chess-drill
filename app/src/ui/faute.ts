/**
 * La bulle d'une erreur : le résultat et le moyen, puis ce que donne une reprise. `reprises` donne à « Montre-moi » les coups que ces phrases racontent.
 * Rien n'est réécrit sur le fond : les phrases de `core/verifie.ts` sont prouvées, ici on les dit avec des mots. Une phrase inconnue reste une phrase.
 */
import { esc } from './dom';
import { kindOf, SAN as COUP } from './notation';

const SAN = `…?${COUP}`, up = (t: string) => (/^[a-h]x?[a-h]?[1-8]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1));
/** Un coup dit avec des mots : « son fou vient en h5 » ; `mine` : « ton pion prend en f5 ». */
const NOM: Record<string, string> = { k: 'son roi', q: 'sa dame', r: 'sa tour', b: 'son fou', n: 'son cavalier', p: 'son pion' };
export function dit(san: string, mine = false): string { const s = san.replace('…', ''), k = kindOf(s); if (s[0] === 'O') return mine ? 'tu roques' : 'il roque'; const sq = /([a-h][1-8])(?:=[NBRQ])?[+#]?$/.exec(s)![1]; return `${mine ? NOM[k].replace('s', 't') : NOM[k]} ${s.includes('x') ? 'prend' : k === 'p' ? 'avance' : 'vient'} en ${sq}`; }
/** Une suite de coups à lui, chacun avec ce qu'il fait. */
const his = (t: string) => t.replace(new RegExp(`(^|puis )(${SAN})(?: suit, et | (prend t(?:on|a) [a-zé]+(?: [a-h][1-8])?)| (?=[a-zé])|(?=[,.]|$))`, 'g'), (all: string, a: string, san: string, takes?: string) => a + (takes ? `${NOM[kindOf(san)]} ${takes}` : `${dit(san)}${/\+$/.test(san) && !/ $/.test(all) ? ' avec échec' : ''}${/ $/.test(all) ? ' et ' : ''}`));
/** « Bxe7 suit, et tu perds la qualité » : le coup d'un côté, ce qu'il fait de l'autre. */
const cut = (t: string): { san: string; text: string } => { let y: RegExpExecArray | null;
  if ((y = new RegExp(`^(${SAN}) suit, et (tu perds .+)$`).exec(t))) return { san: y[1], text: up(y[2]) };
  if ((y = new RegExp(`^(${SAN}) chasse ton roi, qui ne pourra plus roquer$`).exec(t))) return { san: y[1], text: 'Tu ne pourras plus roquer' };
  if ((y = new RegExp(`^(${SAN}) fait mat$`).exec(t))) return { san: y[1], text: 'C\'est mat' };
  if ((y = new RegExp(`^(${SAN}), (puis .+)$`).exec(t))) return { san: y[1], text: up(his(y[2])) };
  if ((y = new RegExp(`^(${SAN}) (.+)$`).exec(t))) return { san: y[1], text: `Il ${y[2]}` };
  return { san: '', text: up(t) }; };
/** Chaque reprise racontée : sa réponse, ma reprise, sa punition, et ce qui arrive au bout. `tried` : mes reprises essayées, dans l'ordre où la phrase en parle. */
export function reprises(lines: string[], tried: string[] = []): { sans: string[]; text: string }[] {
  const out: { sans: string[]; text: string }[] = []; let reply = '', k = 0, x: RegExpExecArray | null;
  for (const l of lines) {
    if ((x = new RegExp(`^Il répond (${SAN})`).exec(l))) { reply = x[1]; continue; }
    const q = /^(?:Tu reprends avec|Avec) .+? \? (.+)\.$/.exec(l), t = q ?? (tried.length === 1 ? /^Si tu reprends, (.+)\.$/.exec(l) : null); if (!t) continue;
    const y = cut(t[1]), mine = tried[k++]; if (reply && mine && y.san) out.push({ sans: [reply, mine, y.san], text: y.text });
  }
  return out;
}
/** Ce qui fait mal, en gras : une seule fois par bulle. */
const PAIN = /tu perds [^.,;:]+|tu finis par y laisser [^.,;:]+|tu n'as plus de pièce|tu tombes à \d+ %|ne (?:pourras?|peux|peut) plus roquer|prend ta (?:dame|tour)|te mate[^.]*|c'est mat|prend ton (?:fou|cavalier)/i;
const COURT = 130;
/** L'explication, courte : le résultat et le moyen, puis ce que donne une reprise. « Montre-moi » joue le reste. */
export function phrases(lines: string[]): string {
  const at = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1), sans = (t: string) => t.replace(/\.$/, '');
  const out: string[] = [], re: string[] = []; let reply = '', head = '', x: RegExpExecArray | null;
  for (const l of lines.flatMap(t => t.split(/(?<=[.?]) (?=(?:Tu perds|Il te mate) )/))) {
    if ((x = new RegExp(`^Il répond (${SAN})(?: : (.+))?\\.$`).exec(l))) { const w = x[2]?.replace(/^il /, ''), one = w && /^(reprend|sort son \S+|sort sa \S+)(.*)$/.exec(w); reply = one ? `${at(NOM[kindOf(x[1])])} ${one[1].split(' ')[0]} en ${/([a-h][1-8])(?:=[NBRQ])?[+#]?$/.exec(x[1])![1]}${one[2]}` : at(his(w ? `${x[1]} ${w}` : x[1])); }
    else if ((x = /^(?:Tu reprends avec|Avec) (.+?) \? (.+)\.$/.exec(l))) re.push(`avec ${x[1]}, ${low(cut(x[2]).text)}`);
    else if ((x = /^(Si tu reprends,|Puis|Plus loin,) (.+)$/.exec(l))) out.push(`${x[1]} ${his(x[2])}`);
    else if (/^Ta position baisse : /.test(l)) { if (!head) head = 'Ta position baisse.'; }
    else if (!head && /^(Tu perds|Au bout de la suite, tu perds|Il te mate|Tu avais mieux|Reprendre ne suffit pas)\b[^.]*\.$/.test(l)) head = l;
    else if (!/^Sinon, /.test(l) || re.length < 2) out.push(l);
  }
  if (re.length) out.unshift(`Si tu reprends ${re.join(' ; ')}.`);
  const first = !head ? (reply ? `${reply}.` : '') : !reply ? head : head === 'Ta position baisse.' ? `${reply}, et ta position baisse.` : `${sans(head)} : ${low(reply)}.`, all = [first, ...out].filter(Boolean);
  // le coup d'avant reste : c'est une autre idée, à retenir
  const d = all.findIndex(t => /^Ça commence au /.test(t)), from = d > 0 ? all.splice(d, 1) : []; if (reply) while (all.length > 2 && all.join(' ').length > COURT) all.pop(); all.push(...from);
  return esc(all.join(' ')).replace(/&#39;/g, '\'').replace(PAIN, t => `<b>${t}</b>`);
}
/** Le verdict, à côté du coup. */
export const MOT: Record<string, string> = { '??': 'est une gaffe', '?': 'est une erreur', '?!': 'est une imprécision' };
