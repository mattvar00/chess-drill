import { describe, expect, it } from 'vitest';
import { advice, habit, learn, rule, story, telling, trapId, troubles, type Moment } from '../src/core/relecture';
import { Chess, tryMove, uciOf } from '../src/core/chess';
import type { Nemesis } from '../src/core/nemesis';
import data from '../src/data/nemesis.json';
import notes from '../src/data/pieges.json';

const T = (data as unknown as Nemesis).traps, N = notes as unknown as Record<string, { k: string; o: string; m: string; b: string; r: string }>;
const M = (moves: string, bad: string, good: string, reply: string[], o: Partial<Moment> = {}): Moment => { const c = new Chess(); const S = moves.split(' '); for (const s of S) tryMove(c, s); const fen = c.fen(), g = tryMove(new Chess(fen), good)!, b = tryMove(new Chess(fen), bad)!; return { i: S.length, kind: 'miss', fen, prev: null, san: b.san, uci: uciOf(b), good: { uci: uciOf(g), san: g.san, text: '' }, wb: 52, wa: 11, loss: 41, find: null, why: '', reply, line: [], me: .7, level: .4, ...o }; };
const PIN = 'e4 c5 Nf3 Nc6 c3 Nf6 e5 Nd5 d4 cxd4 cxd4 d6 Bc4 Nb6 Bb3 dxe5 d5 Na5 Nc3 Bg4 h3';
describe('la partie relue', () => {
  it('dit ce qu\'il répond et ce que ça fait', () => { const m = M(PIN, 'Bh5', 'Bxf3', ['f3e5', 'h5d1', 'b3a4']); expect(troubles(m)[0]).toBe('Il répond Nxe5 : il prend ton pion e5 et attaque ton fou.'); expect(advice(m)[0]).toContain('…Bxf3 prend son cavalier f3'); expect(rule(m)).toContain('Avant de la reculer'); });
  it('montre la fourchette du coup d\'après', () => { expect(troubles(M('d4 d5 c4 c6 Nc3 Bf5 cxd5 cxd5 Qb3 Nc6', 'Qxd5', 'Nf3', ['c6d4', 'c1d2', 'd4c2'])).join(' ')).toContain('Puis …Nc2+ fait échec et attaque à la fois ton roi et ta tour.'); });
  it('« prévu » ne se dit que si c\'est utile : un réflexe revient, un accident non', () => { const m = M(PIN, 'Bh5', 'Bxf3', []); expect(habit(m)).toBe('Un réflexe chez toi : 7 fois sur 10, contre 4 à ton niveau. Je te ramènerai ici.'); expect(habit({ ...m, me: .2 })).toBe(''); expect(habit({ ...m, me: .03 })).toContain('accident'); expect(habit({ ...m, me: null })).toBe(''); });
  it('un réflexe qui coûte devient un piège, jouable', () => { const S = PIN.split(' '), m = M(PIN, 'Bh5', 'Bxf3', ['f3e5']), t = learn(m, [...S, 'Bxf3'], 'b')!; expect(t.sans).toEqual(S); expect(t.id).toBe(trapId('b', m.fen)); expect(learn({ ...m, me: .2 }, S, 'b')).toBeNull(); expect(learn({ ...m, kind: 'slip' }, S, 'b')).toBeNull(); });
  it('raconte la partie en une phrase', () => { const m = M(PIN, 'Bh5', 'Bxf3', []); expect(story([m, { ...m, i: m.i + 2 }], 50).h).toBe('Deux fois la même erreur : …Bh5'); expect(story([m], 50)).toEqual({ h: 'Un seul coup t\'a coûté cher : 11…Bh5', sub: 'Tu finis à 50 %, en reprenant 1 coup.' }); expect(story([], 61).h).toBe('Rien à reprendre'); });
  it('chaque coup se raconte sans remplir', () => { const c = new Chess(), m = tryMove(c, 'a3')!; expect(telling(new Chess().fen(), m, false)).toBe(''); });
  it('les explications écrites vont avec les pièges : mêmes coups, trois phrases courtes', () => { let n = 0; for (const t of T) { const x = N[t.id]; if (!x) continue; n++; expect(x.m, t.id).toBe(t.badU); expect(x.b, t.id).toBe(t.bestU); for (const s of [x.k, x.o, x.r]) expect(s.length).toBeLessThan(215); expect(x.k.length).toBeGreaterThan(20); expect(x.r.length).toBeGreaterThan(20); } expect(n).toBeGreaterThan(0); for (const t of T.filter(t => N[t.id])) expect(t.id).toBe(trapId(t.side, t.sans.reduce((c, s) => { tryMove(c, s); return c; }, new Chess()).fen())); });
});
