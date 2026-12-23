import { describe, expect, it } from 'vitest';
import { VS_AXES, versus, versusCard, weakest } from '../src/core/versus';
import type { Game } from '../src/core/types';

/** Une partie dont chaque coup coûte `me` ou `op` points, en repassant par 50 %. */
const game = (i: number, me: number, op: number, o: Partial<Game> = {}): Game => {
  const color = i % 2 ? 'b' : 'w', wp = [50]; for (let k = 0; k < 40; k++) { const mine = (k % 2 === 0) === (color === 'w'), l = (mine ? me : op) * (1 + (i % 3) / 10); wp.push(k % 4 < 2 ? Math.min(99, Math.max(1, wp[k] + (k % 2 ? l : -l))) : 50); }
  return { id: 'g' + i, t: i, tc: 'rapid', color, res: 'W', sans: Array(40).fill('e4'), wp, nply: 40, st: { ph: [20, null] }, ...o } as unknown as Game;
};
const many = (n: number, me: number, op: number, o: Partial<Game> = {}) => Array.from({ length: n }, (_, i) => game(i, me, op, o));

describe('carte joueur face aux adversaires', () => {
  it('ne donne rien sans assez de parties', () => { expect(versus('ouverture', many(10, 4, 4))).toBeNull(); expect(versus('ouverture', [])).toBeNull(); });
  it('à jeu égal, aucun écart', () => { const v = versus('milieu', many(60, 4, 4))!; expect(v.verdict).toBe('pareil'); expect(v.edge).toBeCloseTo(0, 1); });
  it('le sens de l\'écart : perdre plus par coup, c\'est être en dessous', () => {
    expect(versus('ouverture', many(60, 8, 3))!.verdict).toBe('moins'); expect(versus('ouverture', many(60, 3, 8))!.verdict).toBe('mieux');
    expect(versus('ouverture', many(60, 8, 3))!.edge).toBeLessThan(0);
  });
  it('conclure : compte les parties gagnantes qui ne sont pas gagnées', () => {
    const wp = Array(41).fill(80), L = Array.from({ length: 80 }, (_, i) => game(i, 1, 1, { color: i < 40 ? 'w' : 'b', wp, res: i < 40 ? (i % 2 ? 'W' : 'L') : (i % 4 ? 'L' : 'W') }));
    const v = versus('conclure', L)!; expect(v.me).toBeCloseTo(.5); expect(v.op).toBeCloseTo(.25); expect(v.edge).toBeLessThan(0);
  });
  it('rend les six axes, et ouvre le plus faible', () => {
    const c = versusCard(many(60, 8, 3)); expect(c.map(x => x.key)).toEqual(VS_AXES.map(x => x[0])); expect(c.every(x => x.before === null)).toBe(true);
    expect(['ouverture', 'milieu']).toContain(weakest(c)); expect(weakest([])).toBe('ouverture');
  });
});
