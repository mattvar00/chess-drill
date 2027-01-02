/**
 * L'idée d'un coup adverse, telle que l'échiquier la dessine : une prise, une attaque, ou une menace de mat. Une flèche ne montre que ce que la phrase dit,
 * et seulement si l'échiquier le confirme : la pièce nommée est bien attaquée, le mat annoncé existe bien. Sinon, rien. Logique pure.
 */
import { Chess, tryMove, type Move } from './chess';
import { passed } from './relecture';
import type { Color } from './types';

export type Genre = 'prise' | 'attaque' | 'menace';
export interface Trait { from: string; to: string; /** Un cavalier a une courbe. */ knight?: boolean }
export interface Idee { genre: Genre; traits: Trait[]; /** Ce qui est visé. */ cadres: string[] }

const NOM: Record<string, string> = { pion: 'p', cavalier: 'n', fou: 'b', tour: 'r', dame: 'q', roi: 'k' };
const nu = (san: string) => san.replace(/[+#…]/g, ''), SAN = /…?(?:O-O(?:-O)?|[NBRQK][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[NBRQ])?)[+#]?/;
/** Ce qu'une explication dit du coup `san` : de son nom à la fin de la phrase, ou au coup suivant. `null` : elle n'en parle pas. */
export function dite(lignes: string[], san: string): string | null {
  const n = nu(san); for (const l of lignes) { const x = new RegExp(`(^|[\\s«(])…?${n}(?![\\w=])[+#]?`).exec(l); if (!x) continue;
    const r = l.slice(x.index + x[0].length), fin = [r.search(/[.;?!]/), r.search(/\b(?:puis|ensuite)\b/i), r.search(SAN)].filter(i => i >= 0); return fin.length ? r.slice(0, Math.min(...fin)) : r; }
  return null;
}
/** Pareil, avec la menace prouvée quand elle a sa propre phrase : « Il répond …Qh4. », « Il menace mat en h2. » */
export function dites(lignes: string[], san: string): string | null { const d = dite(lignes, san), m = lignes.find(l => /^Il menace (mat|de gagner) /.test(l)); return d == null || !m || d.includes(m) ? d : `${d} ${m}`; }
/** Les pièces que la phrase dit attaquées, et qui le sont : par la pièce qui vient de jouer, sinon par celle qu'elle a découverte. */
function visees(c: Chess, o: Chess, m: Move, texte: string): { from: string; to: string }[] {
  const moi: Color = m.color === 'w' ? 'b' : 'w', out: { from: string; to: string }[] = [], v = /\b(attaque|cloue|chasse|vise)\b/.exec(texte), P = c.board().flat().filter(p => !!p && p.color === moi) as { type: string; square: string }[];
  const par = (sq: string): string | null => { const A = c.attackers(sq as never, m.color) as string[], B = o.attackers(sq as never, m.color) as string[]; return A.includes(m.to) ? m.to : A.find(s => !B.includes(s)) ?? null; }, neuve = (sq: string) => !(o.attackers(sq as never, m.color) as string[]).includes(m.from);
  const add = (sq: string, from: string | null) => { if (from && !out.some(x => x.to === sq)) out.push({ from, to: sq }); };
  if (v) for (const x of texte.slice(v.index).matchAll(/\b(?:ton|ta|tes(?: deux| trois)?) (pion|cavalier|fou|tour|dame|roi)s?(?: (?:en )?([a-h][1-8]))?/g)) {
    // deux pièces du même nom : celle qu'il n'attaquait pas déjà, puis celle que rien ne garde. Toujours le doute : on ne montre pas au hasard
    const L = P.filter(p => p.type === NOM[x[1]] && (!x[2] || x[2] === p.square) && par(p.square)), N = L.filter(p => neuve(p.square)), Q = N.length ? N : L, tous = x[0].startsWith('tes');
    const U = tous || Q.length < 2 ? Q : Q.filter(p => !c.attackers(p.square as never, moi).length); if (tous || U.length === 1) for (const p of U) add(p.square, par(p.square)); }
  // un échec se voit sur l'échiquier, mais la flèche attend que la phrase en parle
  if (c.isCheck() && /échec|\broi\b|roquer/.test(texte)) { const k = P.find(p => p.type === 'k')!.square, A = c.attackers(k as never, m.color) as string[]; add(k, A.includes(m.to) ? m.to : A[0]); }
  return out;
}
/**
 * L'idée du coup `m`, joué depuis `fen`, quand on en dit `texte`. `avant` : il n'est pas encore sur l'échiquier, la flèche est ce coup et les anneaux ce qu'il vise.
 * Après, les flèches partent de la pièce posée. Une seule idée : une prise annoncée passe avant ce qu'elle attaque.
 */
export function ideeDe(fen: string, m: Move, phrase: string, avant: boolean): Idee | null {
  // « Puis …Bxg2 attaque ta tour » parle du coup d'après
  const texte = phrase.split(/\bpuis\b/i)[0];
  const o = new Chess(fen), c = new Chess(fen); if (!tryMove(c, m.san)) return null; const coup: Trait[] = [{ from: m.from, to: m.to, knight: m.piece === 'n' }];
  if (avant && m.captured) return { genre: 'prise', traits: coup, cadres: [m.flags.includes('e') ? m.to[0] + m.from[1] : m.to] };
  const q = /menace (?:un |le )?mat(?: en ([a-h][1-8]))?/.exec(texte);
  if (q && !c.isGameOver()) { const f = passed(c.fen()), L = f ? (new Chess(f).moves({ verbose: true }) as Move[]).filter(x => x.san.includes('#') && (!q[1] || x.to === q[1])) : [], x = L.find(x => x.from === m.to) ?? L[0]; if (x) return { genre: 'menace', traits: avant ? coup : [{ from: x.from, to: x.to, knight: x.piece === 'n' }], cadres: [x.to] }; }
  const g = /menace de gagner .+ en ([a-h][1-8])/.exec(texte);
  if (g && !c.isGameOver()) { const f = passed(c.fen()), L = f ? (new Chess(f).moves({ verbose: true }) as Move[]).filter(x => x.captured && x.to === g[1]) : [], x = L.find(x => x.from === m.to) ?? (new Set(L.map(x => x.from)).size === 1 ? L[0] : undefined); if (x) return { genre: 'menace', traits: avant ? coup : [{ from: x.from, to: x.to, knight: x.piece === 'n' }], cadres: [x.to] }; }
  const V = visees(c, o, m, texte); return V.length ? { genre: 'attaque', traits: avant ? coup : V, cadres: V.map(x => x.to) } : null;
}
