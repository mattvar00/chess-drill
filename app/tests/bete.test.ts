import { describe, it, expect } from 'vitest';
import type { Game } from '../src/core/types';
import { numbered, spotName, spots, theirMoves } from '../src/core/bete';

const line = (s: string) => [...s.split(' '), ...'a6 a5 h6 h5 b6 b5 g6 g5 f6 f5 e6 e5'.split(' ')].slice(0, 12);
const G = (id: number, s: string, o: Partial<Game>, w: number): Game => ({ id: String(id), tc: 'rapid', color: 'b', res: 'D', sans: line(s), wp: Array(25).fill(100 - w), ...o }) as unknown as Game;
const day = [...Array(20).keys()].map(i => G(i, 'e4 c5 Nf3 Nc6 Bb5', { res: 'W' }, 58)), morra = [...Array(8).keys()].map(i => G(100 + i, i < 6 ? 'e4 c5 d4 cxd4 c3' : 'e4 c5 d4 cxd4 Nf3', { res: 'L' }, i < 6 ? 30 : 60));
const all = [...day, ...morra];

describe('les bêtes noires', () => {
  it('sort le début qui coûte vraiment, une seule fois', () => { const S = spots(all); expect(spotName(S[0].sans)).toBe('Smith-Morra'); expect(S[0]).toMatchObject({ side: 'b', score: 0 }); expect(S.filter(s => s.sans[2] === 'd4')).toHaveLength(1); expect(S.some(s => s.sans.includes('Bb5'))).toBe(false); });
  it('ne conclut rien de quelques parties', () => { expect(spots(all.slice(0, 12))).toEqual([]); expect(spots([...day, ...morra.slice(0, 4)])).toEqual([]); });
  it('laisse souffler une bête noire tenue, pas une ratée', () => { const s = spots(all)[0], now = Date.now(), w = (r: { w: number; redo: number }) => spots(all, [{ t: now, key: s.key, ...r }], now)[0].weight; expect(w({ w: 70, redo: 0 })).toBeLessThan(w({ w: 30, redo: 2 })); expect(w({ w: 30, redo: 2 })).toBeLessThan(s.weight); });
  it('joue ce qu\'on m\'a joué, le plus douloureux d\'abord', () => { expect(theirMoves(all, 'b', ['e4', 'c5', 'd4', 'cxd4']).map(m => [m.san, m.w, m.n])).toEqual([['c3', 18, 6], ['Nf3', 2, 2]]); expect(theirMoves(all, 'w', [])).toEqual([]); });
  it('nomme les débuts simplement', () => { expect(spotName('d4 d5 c4 e5 dxe5'.split(' '))).toBe('Contre-gambit Albin'); expect(spotName(['b3'])).toBe(''); expect(numbered(['d4', 'd5', 'Nf3'])).toBe('1.d4 d5 2.Nf3'); });
});
