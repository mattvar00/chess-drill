import { describe, expect, it } from 'vitest';
import { earlyKey, earlyLeft, earlySet, fits, isAsk, meanCurve, usualFen, usualSlip } from '../src/core/early';
import type { Fault } from '../src/core/analysis';
import type { Game } from '../src/core/types';
const f = (id: string, ply: number, o: Partial<Fault> = {}): Fault => ({ id, game: id, fen: '', side: 'w', ply, theme: '', phase: '', mat: 0, opp: '', date: '2026.12.20', result: 'L', move_no: 9, opening: '',
  best: { san: 'Rg1', uci: 'h1g1', score: '', desc: '', suite: '', reply: null }, played: { san: 'Qe5+', uci: 'd4e5', score: '', wp_before: 60, wp_after: 30, refut: '' }, ...o });
const g = (sans: string, wp: number[], color: 'w' | 'b' = 'w') => ({ sans: sans.split(' '), wp, color } as unknown as Game);
describe('À toi de jouer', () => {
  it("ne garde que l'ouverture, et les questions qui en sont", () => { expect(isAsk(f('a', 16))).toBe(true); expect(isAsk(f('a', 40))).toBe(false); expect(isAsk(f('a', 16, { good: ['a', 'b', 'c', 'd', 'e'] }))).toBe(false); });
  it('accepte un coup aussi bon que le meilleur', () => { const x = f('a', 16, { good: ['e1g1'] }); expect(fits(x, 'h1g1')).toBe(true); expect(fits(x, 'e1g1')).toBe(true); expect(fits(x, 'd4e5')).toBe(false); });
  it("change d'ouverture à chaque position quand c'est possible", () => { const L = ['s1', 's2', 's3', 'a1', 'a2'].map(id => f(id, 16)); expect(earlySet(L, {}, x => x.id[0], 4).map(x => x.id[0]).sort()).toEqual(['a', 'a', 's', 's']); expect(earlySet(L, {}, x => x.id[0], 2).map(x => x.id[0]).sort()).toEqual(['a', 's']); });
  it('une position réussie attend sa date', () => { const now = Date.parse('2026-12-22'), st = { [earlyKey('a')]: { reps: 1, due: now + 864e5 } }; expect(earlySet([f('a', 16), f('b', 16)], st, () => null, 5, now).map(x => x.id)).toEqual(['b']); expect(earlyLeft([f('a', 16), f('b', 16)], st)).toBe(1); });
});
describe('ce que tes parties disent de tes ouvertures', () => {
  it('moyenne tes chances, vues de ton camp', () => { const w = Array(25).fill(60), b = Array(25).fill(60); expect(meanCurve([g('e4', w), g('e4', b, 'b')])).toEqual(Array(25).fill(50)); expect(meanCurve([])).toBeNull(); });
  it('trouve la position habituelle, la plus avancée', () => { const G = [g('e4 c5 Nf3 d6', []), g('e4 c5 Nf3 e6', []), g('e4 c5 Nc3', [])]; expect(usualFen(G)).toContain('/5N2/'); });
  it('dit vers quel coup ça dérape, à partir de trois fois', () => { expect(usualSlip([f('a', 10), f('b', 18), f('c', 20), f('d', 60)])).toBe(18); expect(usualSlip([f('a', 10)])).toBeNull(); });
});
