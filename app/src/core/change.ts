/**
 * Quand rien n'est pris, dire quand même ce qui a changé. On joue deux suites, celle de mon coup et celle du bon ; une idée compte si elle est vraie
 * au bout de la mienne et fausse au bout de l'autre (l'idée de BinProp). Être vraie ne suffit pas : on remet la chose en place sur l'échiquier, et le
 * moteur doit rendre au moins la moitié de la perte. Sinon ce n'est pas la raison, et on ne la dit pas. Logique pure, aucun modèle de langue.
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from './chess';
import { balance } from './puzzle';
import { haul } from './reason';
import { does, own, passed, said, type Moment } from './relecture';
import type { Color } from './types';
import type { Ask, Proof } from './verifie';

type Kind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
interface Man { s: string; t: Kind; c: Color }
/** Une idée vraie dans une position. `key` la reconnaît d'une position à l'autre ; `undo` remet la chose en place, comme dans l'autre suite. */
interface Idea { key: string; text: string; missed?: string; undo: (here: string, there: string) => string | null; /** La même retouche sur une pièce quelconque : ce qu'un pion rend de toute façon. */ control?: (here: string) => string | null; /** La même chose défaite autrement : elle doit compter aussi. */ also?: (here: string) => string | null; /** La case dont parle la phrase : la pièce doit y arriver vite. */ sq?: { s: string; t: Kind; c: Color } }

const VAL: Record<Kind, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
const foe = (c: Color): Color => (c === 'w' ? 'b' : 'w'), col = (s: string) => s.charCodeAt(0) - 97, rank = (s: string, c: Color) => (c === 'w' ? +s[1] : 9 - +s[1]);
const men = (c: Chess): Man[] => c.board().flat().filter(Boolean).map(p => ({ s: p!.square as string, t: p!.type as Kind, c: p!.color as Color }));
const of = (L: Man[], c: Color, t: string) => L.filter(m => m.c === c && t.includes(m.t)), at = (c: Chess, s: string, by: Color) => c.attackers(s as never, by) as string[];
const turn = (fen: string, c: Color) => { const p = fen.split(' '); if (p[1] !== c) p[3] = '-'; p[1] = c; return p.join(' '); };

/** Retouche une position. Rien si elle devient impossible : un roi en prise, un roi de trop. */
function edit(fen: string, f: (c: Chess) => boolean | void, castle?: string): string | null {
  try {
    const c = new Chess(fen); if (f(c) === false) return null; const p = c.fen().split(' '); if (castle) p[2] = castle; p[3] = '-';
    const g = new Chess(p.join(' ')), t = g.turn() as Color, k = g.findPiece({ type: 'k', color: foe(t) } as never); return k.length === 1 && !at(g, k[0] as string, t).length ? g.fen() : null;
  } catch { return null; }
}
const shift = (fen: string, from: string, to: string) => edit(fen, c => { const p = c.get(from as never); if (!p || from === to || c.get(to as never)) return false; c.remove(from as never); return c.put(p, to as never); });
const without = (fen: string, s: string) => edit(fen, c => { c.remove(s as never); });
/** Mes pions comme dans l'autre suite, s'il y en a autant. */
const pawnsAs = (c: Color) => (here: string, there: string) => { const A = of(men(new Chess(here)), c, 'p'), B = of(men(new Chess(there)), c, 'p'); if (A.length !== B.length) return null; return edit(here, g => { for (const a of A) g.remove(a.s as never); for (const b of B) { if (g.get(b.s as never)) return false; g.put({ type: 'p', color: c } as never, b.s as never); } }); };
/** Cette pièce, là où elle est dans l'autre suite. */
const pieceAs = (c: Color, t: Kind, s: string) => (here: string, there: string) => { const B = of(men(new Chess(there)), c, t).filter(b => !new Chess(here).get(b.s as never)); for (const b of B) { const e = shift(here, s, b.s); if (e) return e; } return null; };

/** Une case où cette pièce ne se fait pas prendre. */
const safe = (c: Chess, m: Move) => { const g = new Chess(c.fen()); if (!tryMove(g, m.san)) return false; const he = foe(m.color as Color), A = at(g, m.to, he); if (!A.length) return true; const low = Math.min(...A.map(a => VAL[g.get(a as never)!.type as Kind])), v = VAL[m.piece as Kind] - (m.captured ? VAL[m.captured as Kind] : 0); return low >= v && at(g, m.to, m.color as Color).length > 0; };

/** Les idées vraies dans une position, toutes au détriment de `me`. */
function ideas(fen: string, me: Color, start: string): Idea[] {
  const c = new Chess(fen), L = men(c), he = foe(me), out: Idea[] = [], mine = of(L, me, 'p'), his = of(L, he, 'p'), big = of(L, he, 'q').length > 0 && of(L, he, 'nbr').length >= 2, king = of(L, me, 'k')[0], rights = (f: string) => [...f.split(' ')[2]].filter(x => (me === 'w' ? 'KQ' : 'kq').includes(x));
  const you = (t: Kind) => own(t, true), it = (t: Kind) => own(t, false), home = me === 'w' ? '1' : '8';
  const knight = (here: string, k: number) => { const b = of(men(new Chess(here)), he, 'b')[k]; return b ? edit(here, x => { x.remove(b.s as never); return x.put({ type: 'n', color: he } as never, b.s as never); }) : null; };
  // le roque perdu
  if (big && rights(start).length && !rights(fen).length && 'cdef'.includes(king.s[0]) && rank(king.s, me) <= 2) out.push({ key: 'roque', text: 'Ton roi ne pourra plus roquer.', missed: 'l\'empêcher de roquer',
    undo: here => { const k = of(men(new Chess(here)), me, 'k')[0].s, e = `e${home}`, R = rights(start).filter(x => { const r = new Chess(here).get(`${x.toLowerCase() === 'k' ? 'h' : 'a'}${home}` as never); return r?.type === 'r' && r.color === me; }); if (!R.length) return null; const other = [...here.split(' ')[2]].filter(x => x !== '-' && !(me === 'w' ? 'KQ' : 'kq').includes(x)).join(''), cs = me === 'w' ? R.join('') + other : other + R.join('');
      return edit(here, g => { if (k === e) return; if (g.get(e as never)) return false; g.remove(k as never); return g.put({ type: 'k', color: me } as never, e as never); }, cs); } });
  // le roi sans ses pions ; le pion d'à côté, remis devant lui
  const back = (here: string, f: number) => { const L2 = of(men(new Chess(here)), me, 'p'), q = L2.find(p => Math.abs(col(p.s) - f) === 1 && L2.some(x => x !== p && x.s[0] === p.s[0])) ?? L2.find(p => Math.abs(col(p.s) - f) === 1); return q ? shift(here, q.s, `${String.fromCharCode(97 + f)}${me === 'w' ? 2 : 7}`) : null; };
  if (big && !rights(fen).length && !'de'.includes(king.s[0]) && rank(king.s, me) <= 2) for (const d of [0, -1, 1]) { const f = col(king.s) + d; if (f < 0 || f > 7 || mine.some(p => col(p.s) === f && rank(p.s, me) > rank(king.s, me))) continue; out.push({ key: `abri${f}`, text: `Ton roi n'a plus de pion devant lui sur la colonne ${String.fromCharCode(97 + f)}.`, missed: `ouvrir la colonne ${String.fromCharCode(97 + f)} sur son roi`, undo: (here, there) => pawnsAs(me)(here, there) ?? back(here, f) }); }
  // un pion que plus rien n'arrête
  for (const p of his) { const r = rank(p.s, he); if (r < (pawnsOnly(fen) ? 4 : 5) || mine.some(q => Math.abs(col(q.s) - col(p.s)) <= 1 && rank(q.s, he) > r)) continue; out.push({ key: `passe${col(p.s)}`, text: `Son pion ${p.s} est passé : aucun de tes pions ne peut plus l'arrêter.`, sq: p, missed: `te faire un pion passé en ${p.s}`, undo: here => { const q = of(men(new Chess(here)), he, 'p').filter(x => x.s[0] === p.s[0]).sort((a, b) => rank(b.s, he) - rank(a.s, he))[0]; return q ? without(here, q.s) : null; },
    control: here => { const q = of(men(new Chess(here)), he, 'p').find(x => x.s[0] !== p.s[0]); return q ? without(here, q.s) : null; } }); }
  // une pièce installée chez moi, qu'aucun pion ne chasse
  for (const p of of(L, he, 'nb')) { const r = rank(p.s, me); if (r < 2 || r > 5 || (p.t === 'b' && r > 4) || !at(c, p.s, he).some(s => c.get(s as never)!.type === 'p')) continue; if (mine.some(q => Math.abs(col(q.s) - col(p.s)) === 1 && rank(q.s, me) < r)) continue; out.push({ key: `poste${p.t}`, text: `Son ${p.t === 'n' ? 'cavalier' : 'fou'} s'installe en ${p.s} : aucun de tes pions ne peut le chasser.`, missed: `installer ton ${p.t === 'n' ? 'cavalier' : 'fou'} en ${p.s}`, sq: p, undo: pieceAs(he, p.t, p.s) }); }
  // une tour entrée chez moi
  for (const p of of(L, he, 'r')) if (rank(p.s, me) === 2) out.push({ key: 'entree', text: `Sa tour entre chez toi, en ${p.s}.`, missed: `faire entrer ta tour en ${p.s}`, sq: p, undo: pieceAs(he, 'r', p.s) });
  // une pièce à moi qui ne peut plus sortir
  const g = ((): Chess | null => { try { return c.isCheck() && c.turn() === me ? null : new Chess(turn(fen, me)); } catch { return null; } })();
  if (g && !g.isCheck()) { const M = g.moves({ verbose: true }) as Move[]; for (const p of of(L, me, 'nbrq')) { const s0 = new Chess(start).get(p.s as never); if (rank(p.s, me) === 1 && s0?.type === p.t) continue; const mv = M.filter(m => m.from === p.s); if (mv.some(m => safe(g, m))) continue; out.push({ key: `enferme${p.t}`, text: `${you(p.t)[0].toUpperCase()}${you(p.t).slice(1)} ${p.s} est enfermé${'rq'.includes(p.t) ? 'e' : ''} : aucune case sûre où aller.`, missed: `enfermer ${it(p.t)} ${p.s}`, sq: p, undo: pieceAs(me, p.t, p.s) }); } }
  // des pions abîmés
  for (const p of mine) { const f = col(p.s); if (mine.some(q => q !== p && col(q.s) === f && rank(q.s, me) > rank(p.s, me)) && !mine.some(q => Math.abs(col(q.s) - f) === 1)) out.push({ key: `double${f}`, text: `Tes pions de la colonne ${p.s[0]} sont doublés et isolés.`, missed: `lui laisser des pions doublés et isolés en ${p.s[0]}`, undo: pawnsAs(me) }); else if (!mine.some(q => Math.abs(col(q.s) - f) === 1) && at(c, p.s, he).length) out.push({ key: `isole${f}`, text: `Ton pion ${p.s} est isolé et attaqué : aucun pion ne peut le garder.`, missed: `lui laisser un pion isolé en ${p.s}`, undo: pawnsAs(me) }); }
  // en finale, son roi entre chez moi
  const k2 = of(L, he, 'k')[0]; if (!big && !of(L, he, 'q').length && rank(k2.s, me) <= 4 && rank(k2.s, me) > 1) out.push({ key: 'roi', text: 'Son roi passe et entre chez toi.', missed: 'faire entrer ton roi chez lui', undo: pieceAs(he, 'k', k2.s) });
  // le centre
  if (big && +start.split(' ')[5] <= 20) { const mid = his.filter(p => 'de'.includes(p.s[0]) && rank(p.s, he) >= 4); if (mid.length === 2 && !mine.some(p => 'de'.includes(p.s[0]) && rank(p.s, me) >= 4)) out.push({ key: 'centre', text: 'Il tient tout le centre avec ses pions d et e.', missed: 'tenir tout le centre avec tes pions d et e', undo: pawnsAs(he) }); }
  // la paire de fous
  if (of(L, he, 'b').length === 2 && of(L, me, 'b').length < 2) out.push({ key: 'paire', text: 'Il garde ses deux fous, et toi non.', missed: 'garder tes deux fous', undo: here => knight(here, 0), also: here => knight(here, 1) });
  return out;
}

interface Walk { F: string[]; S: Move[] }
const walk = (fen: string, L: string[], n = 14): Walk => { const c = new Chess(fen), F = [fen], S: Move[] = []; for (const u of L.slice(0, n)) { const m = tryMove(c, uciToObj(u)); if (!m) break; S.push(m); F.push(c.fen()); } return { F, S }; };
/** Les positions calmes d'une suite, à partir du deuxième coup. */
const calm = ({ F, S }: Walk) => F.filter((_, k) => k >= 2 && !S[k - 1].captured && !S[k - 1].san.includes('+') && !S[k]?.captured);
const pawnsOnly = (f: string) => !/[nbrq]/i.test(f.split(' ')[0]);

/** La raison, quand rien n'est pris. Une phrase, ou rien. `half` : la part de la perte que le moteur doit rendre. */
async function change(m: Moment, ask: Ask, half = .5): Promise<{ id: string; text: string } | null> {
  const me = new Chess(m.fen).turn() as Color, he = foe(me), need = Math.max(8, m.loss * half); if (!m.good) return null;
  const grow = async (L: string[]) => { let w = walk(m.fen, L); for (let k = 0; k < 2 && (w.S.length < 8 || (w.S.length < 14 && calm(w).length < 2)); k++) { const e = await ask(w.F[w.F.length - 1]); if (!e?.pv.length) break; w = walk(m.fen, [...w.S.map(uciOf), ...e.pv]); } return w; };
  const on = async (w: Walk) => { const e = await ask(w.F[w.F.length - 1]); return walk(m.fen, [...w.S.map(uciOf), ...(e?.pv ?? [])], 24); };
  const B = await grow([m.uci, ...m.reply]), G = await grow(m.line[0] === m.good.uci ? m.line : [m.good.uci]); if (B.S.length < 2) return null; const r = B.S[1], f1 = B.F[2];
  // un pion va à dame
  const queen = (w: Walk, c: Color) => w.S.slice(0, 11).find(x => x.color === c && x.promotion === 'q'), q = queen(B, he); if (q && !queen(G, he) && m.wa < 30) return { id: 'dame', text: `Son pion ${q.from[0]} va à dame.` };
  const q2 = queen(G, me); if (q2 && !queen(B, me) && m.wb > 70) return { id: 'dame+', text: `Tu avais mieux : amener ton pion ${q2.from[0]} à dame.` };
  // tout s'échange, et la finale de pions ne tient pas
  const bare = B.F.find((f, k) => k >= 1 && k <= 7 && pawnsOnly(f)); if (bare && !pawnsOnly(m.fen) && !G.F.slice(0, 8).some(pawnsOnly)) { const e = await ask(bare); if (e && m.wb - e.w >= need) { if (e.w < 20) return { id: 'finale', text: 'Tout s\'échange, et la finale de pions est perdue.' }; if (e.w > 40 && e.w < 60 && m.wb >= 75) return { id: 'finale', text: 'Tout s\'échange, et la finale de pions est seulement nulle.' }; } }
  // le moteur mate, ou il donne échec sans fin
  if (G.S.some((x, k) => k % 2 === 0 && x.san.includes('#'))) return { id: 'mat+', text: 'Tu avais mieux : un mat.' };
  const P = B.F.slice(1, 13).map(f => f.split(' ').slice(0, 2).join(' ')), again = new Set(P).size < P.length; if (again && m.wb >= 60 && m.wa > 45 && m.wa < 55) return { id: 'nulle', text: 'Les mêmes coups se répètent ensuite : ce n\'est plus que nulle.' };
  // à la fin des deux suites, ce que j'ai en moins
  let D = again ? '' as const : short(B, G, me);
  // du matériel va et vient : la suite, prolongée des deux côtés, doit dire pareil
  if (D) { const D2 = short(await on(B), await on(G), me); if (!D2 || D2.less !== D.less || D2.more !== D.more) D = ''; }
  // un pion seul est trop fragile : une fois sur deux, plus loin, il revient. Une pièce de moins se voit dans la perte ; sinon la suite s'est arrêtée au milieu d'un échange
  if (D && (D.less === 'un pion' || /dame|(pièce|tour)s? et/.test(D.less) || /pièce|tour|dame/.test(D.more) || m.loss < (/tour/.test(D.less) ? 35 : /pièce|qualité/.test(D.less) ? 22 : 0))) D = '';
  if (D) { return { id: 'moins', text: `Au bout de la suite, tu as ${D.less} de moins qu'avec le bon coup${D.more ? `, contre ${D.more}` : ''}.` }; }
  // finale de pions gagnée, puis nulle : son roi est arrivé devant mon pion
  if (pawnsOnly(m.fen) && m.wb >= 80 && m.wa > 35 && m.wa < 65) { const front = (w: Walk) => { const L = men(new Chess(w.F[Math.min(w.F.length - 1, 9)])), k = of(L, he, 'k')[0]; return of(L, me, 'p').find(p => Math.abs(col(p.s) - col(k.s)) <= 1 && rank(k.s, me) > rank(p.s, me)); }, p = front(B); if (p && !front(G)) return { id: 'devant', text: 'Son roi arrive à temps devant ton pion : ce n\'est plus que nulle.' }; }
  // sa réponse était déjà sa menace : même si je passe mon tour, elle fait mal pareil
  const idle = passed(m.fen), sharp = !!idle && r.piece !== 'k' && !!tryMove(new Chess(idle), r.san) && (!!r.captured || /\+/.test(r.san) || /attaque|cloue|mat\b/.test(does(idle, r, false))), e0 = sharp ? await ask(idle) : null; if (e0 && e0.pv[0] === uciOf(r)) { const c = new Chess(idle); tryMove(c, r.san); const z = c.isGameOver() ? null : await ask(c.fen()); // le bon coup doit l'arrêter ; et si le mien l'atténue beaucoup, le mal vient d'ailleurs
    if (z && m.wb - z.w >= need && m.wb - e0.w >= need && m.wa - z.w < 10 && (!G.S[1] || uciOf(G.S[1]) !== uciOf(r))) return { id: 'deja', text: 'Il menaçait déjà ce coup, et le tien ne l\'arrête pas.' }; }
  // ce qu'il menace après sa réponse, et qu'il ne menaçait pas après le bon coup
  const swap = !!r.captured || B.S[2]?.to === r.to || /\+/.test(r.san), T = swap ? null : await looms(f1, he, ask); if (T) { const g2 = B.S[2]?.from === T.u ? T : G.F[2] ? await looms(G.F[2], he, ask) : null; if (!g2 || g2.u !== T.u) return { id: 'menace', text: T.text }; }
  const L = await left(m, r, f1, need, ask); if (L) return L;
  return await differ(m, B, G, me, need, ask, on);
}
/** Le matériel que j'ai en moins au bout de ma suite, comparé à l'autre : le même à deux moments calmes de chaque côté, sinon on ne sait pas. */
function short(B: Walk, G: Walk, me: Color): { less: string; more: string } | '' {
  const b = calm(B).slice(-2), g = calm(G).slice(-2); if (b.length < 2 || g.length < 2) return ''; const n = (f: string) => balance(f, me), lo = Math.min(...g.map(n)) - Math.max(...b.map(n)); if (lo < 1 || Math.abs(n(b[0]) - n(b[1])) > .5 || Math.abs(n(g[0]) - n(g[1])) > .5) return '';
  const count = (f: string, c: Color, t: string) => of(men(new Chess(f)), c, t).length, d = (t: string) => (count(g[1], me, t) - count(g[1], foe(me), t)) - (count(b[1], me, t) - count(b[1], foe(me), t)), X = { q: d('q'), r: d('r'), m: d('bn'), p: d('p') };
  // la qualité : une tour contre une pièce
  const swap = X.r > 0 && X.m < 0 && !X.q; if (swap) { X.r--; X.m++; } const say = (k: number, one: string, many: string) => (k === 1 ? one : `${['', '', 'deux', 'trois', 'quatre'][k] ?? k} ${many}`), L: [number, string, string][] = [[X.q, 'une dame', 'dames'], [X.r, 'une tour', 'tours'], [X.m, 'une pièce', 'pièces'], [X.p, 'un pion', 'pions']];
  const less = [...(swap ? ['la qualité'] : []), ...L.filter(x => x[0] > 0).map(x => say(...x))], more = L.filter(x => x[0] < 0).map(x => say(-x[0], x[1], x[2])); if (!less.length || less.length > 2 || more.length > 1) return ''; return { less: less.join(' et '), more: more[0] ?? '' };
}
/** Si je ne fais rien, que prend-il ? Une menace dont il tire vraiment quelque chose, dite par sa première prise. */
async function looms(f: string, he: Color, ask: Ask): Promise<{ u: string; text: string } | null> {
  const p = passed(f); if (!p) return null; const e = await ask(p), now = e?.pv[0] ? await ask(f) : null; if (!e || !now || now.w - e.w < 14) return null; const { F, S } = walk(p, e.pv); if (!S.length) return null; const x = S[0], u = e.pv[0].slice(2, 4);
  const k = S.findIndex(y => y.san.includes('#')); if (k >= 0 && k <= 4) return { u, text: k ? 'Il menace de te mater en quelques coups.' : `Il menace mat en ${u}.` };
  if (!x.captured) return null; const C = F.map((_, i) => i).filter(i => i >= 2 && !S[i - 1].captured && !S[i]?.captured); if (!C.length || Math.min(...C.map(i => balance(F[i], he) - balance(p, he))) < 1) return null;
  const what = haul(p, F[C[0]], he); return what ? { u, text: `Il menace de gagner ${what} en ${u}.` } : null;
}
/** Mon coup fait pire que passer mon tour : il a lâché quelque chose. La case que ma pièce gardait, et où il arrive. */
async function left(m: Moment, r: Move, f1: string, need: number, ask: Ask): Promise<{ id: string; text: string } | null> {
  const p = passed(m.fen), b = tryMove(new Chess(m.fen), m.san)!; if (!p || b.piece === 'k' || b.captured || (r.piece === 'p' && !r.captured)) return null; const c = new Chess(p); if (!tryMove(c, r.san)) return null;
  const was = at(new Chess(m.fen), r.to, b.color as Color).includes(b.from), is = at(new Chess(f1), r.to, b.color as Color).includes(b.to); if (!was || is) return null;
  const [x, y] = [await ask(c.fen()), await ask(f1)]; if (!x || !y || x.w - y.w < need) return null; const P = own(b.piece, true); return { id: 'garde', text: `${P[0].toUpperCase()}${P.slice(1)} ne garde plus ${r.to}, et il ${r.captured ? 'en profite' : 's\'y installe'}.` };
}
/** Les idées vraies d'un côté, fausses de l'autre et fausses avant mon coup, chacune essayée au moteur en la défaisant. */
async function differ(m: Moment, B: Walk, G: Walk, me: Color, need: number, ask: Ask, on: (w: Walk) => Promise<Walk>): Promise<{ id: string; text: string } | null> {
  const b = calm(B).slice(-2), g = calm(G).slice(-2); if (!b.length || !g.length) return null; let tries = 0;
  const run = async (X: string[], Y: string[], c: Color, sign: 1 | -1) => {
    const keys = X.map(f => ideas(f, c, m.fen)), not = new Set([m.fen, ...Y].flatMap(f => ideas(f, c, m.fen).map(i => i.key))), here = X[X.length - 1], there = Y[Y.length - 1];
    const L = keys[keys.length - 1].filter(i => keys.every(k => k.some(j => j.key === i.key)) && !not.has(i.key)); if (!L.length) return null; const base = await ask(here); if (!base) return null;
    for (const i of L) { if (tries++ > 4) return null; const u = i.undo(here, there); if (!u) continue; const e = await ask(u); if (!e || sign * (e.w - base.w) < need) continue; const k = i.control?.(here), o = k ? await ask(k) : null; if (o && sign * (e.w - o.w) < 8) continue;
      if (i.sq && !soon(c === me ? B : G, i.sq)) continue; const also = i.also?.(here); if (i.also) { const a = also ? await ask(also) : null; if (!a || sign * (a.w - base.w) < need) continue; }
      // et pareil à l'autre moment calme : une seule position peut tromper
      if (X.length > 1) { const v = i.undo(X[0], Y[0]), [a, z] = [v ? await ask(v) : null, await ask(X[0])]; if (!a || !z || sign * (a.w - z.w) < need) continue; }
      // encore vrai plus loin, et toujours faux de l'autre côté
      const [x, y] = [calm(await on(c === me ? B : G)), calm(await on(c === me ? G : B))], has = (f?: string) => !!f && ideas(f, c, m.fen).some(j => j.key === i.key); if (!has(x[x.length - 1]) || !has(x[x.length - 2]) || has(y[y.length - 1]) || has(y[y.length - 2])) continue; return i; }
    return null;
  };
  const bad = await run(b, g, me, 1); if (bad) return { id: bad.key, text: bad.text }; const good = await run(g, b, foe(me), -1); if (good?.missed) return { id: `${good.key}+`, text: `Tu avais mieux : ${good.missed}.` };
  return null;
}
const soon = (w: Walk, q: Man) => w.F.slice(0, 6).some((f, k) => { const p = k > 1 ? new Chess(f).get(q.s as never) : null; return p?.type === q.t && p.color === q.c; });

/**
 * Le coup d'avant qui a rendu l'erreur possible. On remet la pièce où elle était, puis on rejoue mon erreur et sa réponse : si la moitié de la perte
 * disparaît, et que ce coup-là coûtait déjà, c'est là que ça a commencé. Encore faut-il savoir dire pourquoi sur l'échiquier : ce qu'elle gardait.
 * `before` : les coups de la partie jusqu'à mon erreur.
 */
async function origin(m: Moment, before: string[], ask: Ask): Promise<{ id: string; text: string; i: number } | null> {
  const c = new Chess(), S: Move[] = [], F = [c.fen()]; for (const u of before) { const x = tryMove(c, uciToObj(u)); if (!x) return null; S.push(x); F.push(c.fen()); } if (c.fen().split(' ')[0] !== m.fen.split(' ')[0]) return null;
  const me = c.turn() as Color, he = foe(me), now = new Chess(m.fen), w = walk(m.fen, [m.uci, ...m.reply]), r = w.S[1]; if (!r || m.loss < 12) return null; const need = Math.max(10, m.loss / 2), base = await ask(w.F[2]); if (!base) return null;
  // ses prises dans la punition, et la case où il arrive d'abord
  const hits = [...new Set([r.to as string, ...w.S.slice(1, 6).filter(x => x.color === he && x.captured).map(x => x.to as string)])];
  for (let k = S.length - 2, n = 0; k >= 0 && n < 3; k -= 2, n++) {
    const a = S[k]; if (a.captured || a.san.startsWith('O') || a.promotion) continue; const p = now.get(a.to as never); if (!p || p.type !== a.piece || p.color !== me || now.get(a.from as never) || uciToObj(m.uci).from === a.to) continue;
    const back = shift(m.fen, a.to, a.from); if (!back) continue; const b = new Chess(back), g = hits.find(s => s !== a.to && at(b, s, me).includes(a.from) && !at(now, s, me).includes(a.to)); if (!g) continue;
    if (!tryMove(b, m.san) || !tryMove(b, r.san)) continue; const e = await ask(b.fen()); if (!e || e.w - base.w < need) continue;
    // un coup qui était bon ne se reproche pas
    const [x, y] = [await ask(F[k]), await ask(F[k + 1])]; if (!x || !y || x.w - y.w < 8) continue;
    const P = own(a.piece, true); return { id: 'gardait', i: k, text: `Ça commence au ${k < 2 ? '1er' : `${Math.floor(k / 2) + 1}e`} coup : en ${a.to}, ${P} ne garde plus ${g}.` };
  }
  return null;
}

/** Le moteur dans un temps donné. Un essai qui manque arrête tout : une phrase à moitié vérifiée ne se dit pas. */
const within = (ask: Ask, ms: number): ((f: string) => Promise<{ w: number; pv: string[] }>) => { const end = Date.now() + ms; return async f => { const e = Date.now() < end ? await ask(f) : null; if (!e) throw new Error('trop tard'); return e; }; };
const BARE = /^Ta position baisse/;
/** L'explication prouvée, complétée : la raison à la place de la mesure seule, puis le coup d'avant qui a tout permis. `before` : la partie jusqu'à mon erreur. */
export async function deepen(m: Moment, P: Proof, before: string[], ask: Ask, ms = [4000, 2000]): Promise<Proof & { ids: string[] }> {
  const seen = new Map<string, ReturnType<Ask>>(), once: Ask = f => seen.get(f) ?? seen.set(f, ask(f)).get(f)!;
  const C = P.ko.some(t => BARE.test(t)) ? await change(m, within(once, ms[0])).catch(() => null) : null, O = before.length && !/^Tu avais mieux/.test(C?.text ?? P.ko[0] ?? '') ? await origin(m, before, within(once, ms[1])).catch(() => null) : null;
  return { ...P, ko: [...P.ko.map(t => (C && BARE.test(t) ? C.text : t)), ...(O ? [O.text] : [])], ids: [C?.id, O?.id].filter((x): x is string => !!x) };
}
