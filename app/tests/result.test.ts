import { describe, expect, it } from 'vitest';
import { exitShift, learnedAt, leaversOf, proofOf, resultOf } from '../src/core/result';
import { schedulePos } from '../src/core/schedule';
import type { Meet } from '../src/core/played';
import type { Game } from '../src/core/types';
const S = { exit: 17, rest: 45 };
const game = (out: number, res: 'W' | 'D' | 'L', o: Partial<Game> = {}) => ({ id: 'g', color: 'w', res, t: 0, tc: 'rapid', sans: [], wp: [...Array(24).fill(50), out, out], a: { status: 'in' }, ...o }) as unknown as Game;
const many = (n: number, f: (i: number) => Game) => Array.from({ length: n }, (_, i) => f(i));
describe('le résultat d\'une ouverture', () => {
  it('la sortie se lit de mon côté, et une partie finie avant le 12e coup ne compte pas', () => {
    expect(resultOf([game(30, 'W', { color: 'b' })], S)!.out).toBe(70);
    expect(resultOf([game(30, 'W', { wp: [50, 50] })], S)).toBeNull();
  });
  it('un écart n\'est sûr que s\'il dépasse le hasard', () => {
    expect(resultOf(many(20, () => game(65, 'W')), S)!.sure).toBe(true);   // ± 7,5
    expect(resultOf(many(20, () => game(43, 'L')), S)!.sure).toBe(false);
    expect(resultOf(many(10, i => game(60, i % 2 ? 'W' : 'L')), S)!.restSure).toBe(false);
  });
  it('qui quitte la ligne : un coup aussi bon n\'est pas une erreur', () => {
    const dev = (cls: string) => game(50, 'D', { a: { status: 'dev', ply: 0 }, cls: [cls] } as unknown as Partial<Game>);
    expect(leaversOf([dev('best'), dev('mistake'), game(50, 'D', { a: { status: 'gap' } } as unknown as Partial<Game>), game(50, 'D')])).toEqual({ fine: 1, fix: 1, him: 1 });
  });
});
describe('la preuve que ça sert', () => {
  it('la date d\'apprentissage reste celle du premier passage', () => {
    const a = schedulePos(undefined, 'good', undefined, 1000), b = schedulePos(a, 'good', undefined, 9e8);
    expect(a.first).toBe(1000); expect(b.first).toBe(1000); expect(learnedAt(b)).toBe(1000);
    // progression d'avant : on remonte d'un intervalle, sans jamais passer après le dernier passage
    const old = { reps: 2, last: 1e9, ivl: 7, ease: 2.5 }; expect(learnedAt(old)!).toBeLessThan(1e9); expect(learnedAt({ reps: 1, last: 5, ivl: 3 })).toBe(5); expect(learnedAt(undefined)).toBeNull();
    expect(schedulePos({ reps: 1, last: 5, ivl: 3 }, 'good', undefined, 9e8).first).toBe(5);
  });
  it('avant, après, jamais : sans les deux premiers coups', () => {
    const m = (id: string, t: number, ok: boolean, ply = 6): Meet => ({ id, sys: 'A1', ok, t, game: '', opp: '', ply, san: '', want: '' });
    const p = proofOf([['a', [m('a', 1, false), m('a', 9, true), m('a', 9, true, 2)]], ['b', [m('b', 3, false)]]], id => (id === 'a' ? { reps: 1, last: 5 } : undefined));
    expect(p).toEqual({ before: [1, 0], after: [1, 1], never: [1, 0] });
  });
  it('avant et après ne se comparent qu\'avec dix parties de chaque côté', () => {
    const l = [...many(12, () => game(45, 'L', { t: 1 })), ...many(4, () => game(60, 'W', { t: 9 }))];
    expect(exitShift(l, 5000, S)).toEqual({ need: 6 }); expect(exitShift(l, 500, S)).toBeNull();
    expect(exitShift([...l, ...many(16, () => game(60, 'W', { t: 9 }))], 5000, S)).toMatchObject({ before: 45, after: 60, sure: true });
  });
});
