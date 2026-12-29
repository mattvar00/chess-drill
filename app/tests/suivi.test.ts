import { describe, expect, it } from 'vitest';
import suivi from '../src/data/suivi.json';
import lecons from '../src/data/lecons.json';
import { needed, state, verdict, type Rule } from '../src/core/suivi';

const R = (k: string, i: number) => (suivi as any)[k][i].r as Rule[], s = (t: string) => t.split(' ');
describe('le suivi des leçons', () => {
  it('chaque idée a sa règle et son passé', () => { for (const [k, l] of Object.entries(lecons as any)) { expect((suivi as any)[k]?.length, k).toBe((l as any).i.length); for (const x of (suivi as any)[k]) expect(x.p, k).toMatch(/k/); } });
  it('…c5 trop tôt contre la Londres : refait, réussi, ou pas concerné', () => {
    expect(verdict(R('Londres|1', 0), s('d4 d5 Bf4 Nf6 e3 Bf5 Nf3 c5'), false, null)).toEqual({ v: 'ko', ply: 7 });
    expect(verdict(R('Londres|1', 0), s('d4 d5 Bf4 Nf6 e3 Bf5 Nf3 Nbd7'), false, null)).toEqual({ v: 'ok', ply: 7 });
    expect(verdict(R('Londres|1', 0), s('d4 d5 Bf4 c5 e3 Nc6'), false, null)).toBeNull(); });
  it('un bon coup jamais venu compte comme raté', () => { expect(verdict(R('Marshall|0', 0), s('d4 d5 c4 Nf6 cxd5 Nxd5 e4 Nf6 Nc3 e6 Nf3 Bb4 Bd3'), true, null)?.v).toBe('ok'); expect(verdict(R('Marshall|0', 0), s('d4 d5 c4 Nf6 cxd5 Nxd5 e4 Nf6 Nc3 e6 Nf3 Bb4 Bg5'), true, null)?.v).toBe('ko'); });
  it('f4 n\'est une erreur que s\'il coûte', () => { const g = s('d4 d5 Nf3 Nf6 e3 e6 Bd3 Be7 O-O O-O Nbd2 c5 b3 Nc6 Bb2 b6 Ne5 Bb7 f4'), w = g.map(() => 55); expect(verdict(R('Ton pion f|0', 0), g, true, [...w, 54])?.v).toBe('ok'); expect(verdict(R('Ton pion f|0', 0), g, true, [...w, 40])?.v).toBe('ko'); });
  it('acquis : seulement par des parties d\'après la leçon, et d\'autant plus que l\'erreur était rare', () => { expect(needed(.9)).toBe(3); expect(needed(.3)).toBeGreaterThan(7); expect(state('kkooooo', []).done).toBe(false); expect(state('kkkk', ['ok', 'ok', 'ok']).done).toBe(true); expect(state('kkkk', ['ok', 'ok', 'ko', 'ok'])).toMatchObject({ streak: 1, done: false, last: ['ko', 'ok', 'ok', 'ko', 'ok'] }); });
});
