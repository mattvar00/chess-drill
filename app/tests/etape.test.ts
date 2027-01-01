import { describe, expect, it } from 'vitest';
import { countsOf, draw, etapesOf, exitPath, rested, suiteId } from '../src/core/etape';
import type { Meet } from '../src/core/played';
import type { Game } from '../src/core/types';

/** Une rapide de quarante demi-coups sortie du cours au dixième : `me` et `he`, ce que chacun perd à chaque coup ensuite. */
let id = 0;
const game = (me: number, he: number, o: Partial<Game> = {}): Game => { const wp = [50]; for (let i = 0; i < 40; i++) wp.push(i < 11 ? 50 : wp[i] + (i % 2 ? he : -me)); return { id: `g${id++}`, tc: 'rapid', color: 'w', t: 0, sans: Array(40).fill('x'), wp, a: { ply: 10 }, ...o } as unknown as Game; };
const many = (n: number, me: number, he: number) => Array.from({ length: n }, (_, i) => game(me + (i % 3 - 1) * .3, he));
const meets = (G: Game[], n: number, ko: number): Meet[] => Array.from({ length: n }, (_, i) => ({ id: 'p', sys: 's', ok: i >= ko, t: i, game: G[i % G.length].id, opp: '', ply: 6, san: 'a', want: 'b' }));

describe('où une ouverture me coûte', () => {
  it('le début : bien plus d\'erreurs que dans les autres ouvertures', () => { const A = many(20, 1, 1), B = many(20, 1, 1), C = many(20, 1, 1); expect([...etapesOf(new Map([['a', A], ['b', B], ['c', C]]), [meets(A, 74, 11), meets(B, 80, 2), meets(C, 80, 2)])]).toEqual([['a', 'debut']]); });
  it('la suite : je perds plus que lui, et plus que d\'habitude', () => { const A = many(20, 3, 1), B = many(40, 1, 1), C = many(40, 1, 1); expect([...etapesOf(new Map([['a', A], ['b', B], ['c', C]]), [])]).toEqual([['a', 'suite']]); });
  it('rien quand je perds partout pareil', () => { expect(etapesOf(new Map([['a', many(20, 3, 1)], ['b', many(20, 3, 1)]]), []).size).toBe(0); });
  it('rien sur moins de dix parties, ni sur deux erreurs', () => { const A = many(9, 3, 1), B = many(40, 1, 1), C = many(20, 1, 1); expect(etapesOf(new Map([['a', A], ['b', B], ['c', C]]), [meets(A, 9, 8), meets(B, 200, 1), meets(C, 20, 2)]).size).toBe(0); });
  it('se tait sans parties', () => { expect(etapesOf(new Map(), []).size).toBe(0); });
});
describe('la suite contre le Némésis', () => {
  const L = (s: string) => [...s.split(' '), ...Array(20).fill('x')], G = [...Array(3)].map(() => game(1, 1, { sans: L('a b c d e f'), a: { ply: 6 } as Game['a'] })).concat([game(1, 1, { sans: L('a b c d e g'), a: { ply: 6 } as Game['a'] })]);
  it('part de la sortie la plus fréquente, puis varie', () => { const now = 1e12, p = exitPath(G, [], now)!; expect(p.join(' ')).toBe('a b c d e f'); expect(exitPath(G, [{ t: now, key: 'k', line: suiteId(p), w: 50, redo: 0 }], now)!.join(' ')).toBe('a b c d e g'); });
  it('ne part pas d\'une sortie trop tôt', () => { expect(exitPath([game(1, 1, { a: { ply: 3 } as Game['a'] })])).toBeNull(); });
  it('une ouverture jouée aujourd\'hui se repose', () => { const r = { t: 1e12, key: 'k', line: '', w: 1, redo: 0 }; expect(rested('k', [r], 1e12 + 1)).toBe(false); expect(rested('k', [r], 1e12 + 864e5)).toBe(true); });
});
describe('la partie au hasard', () => {
  const L = [{ k: 'a', n: 60 }, { k: 'b', n: 30 }, { k: 'c', n: 10 }], w = (x: { n: number }) => x.n;
  it('ne change pas tant que rien n\'est joué', () => { expect(draw(L, w, '1:2')).toBe(draw(L, w, '1:2')); expect(draw([], w, 's')).toBeUndefined(); });
  it('tire chaque ouverture, à la fréquence où on me la joue', () => { const n: Record<string, number> = { a: 0, b: 0, c: 0 }; for (let i = 0; i < 3000; i++) n[draw(L, w, `20000:${1.8e12 + i * 6e5}`)!.k]++; expect(Math.abs(n.a / 3000 - .6)).toBeLessThan(.05); expect(Math.abs(n.b / 3000 - .3)).toBeLessThan(.05); expect(Math.abs(n.c / 3000 - .1)).toBeLessThan(.05); });
});
describe('où j\'en suis', () => {
  it('compte mes bons coups et les parties tenues après le cours', () => { const G = [...many(8, 3, 1), ...many(4, 1, 3)]; expect(countsOf(G, [meets(G, 20, 3)])).toEqual({ debut: [17, 20], suite: [4, 12] }); });
  it('se tait sous dix parties, ou sous dix passages', () => { const A = many(9, 1, 1), B = many(12, 3, 1); expect(countsOf(A, [meets(A, 40, 1)])).toEqual({ debut: null, suite: null }); expect(countsOf(B, [meets(B, 9, 1)]).debut).toBeNull(); });
});
