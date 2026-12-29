import { describe, expect, it } from 'vitest';
import { Chess } from '../src/core/chess';
import { gesture, lessonFrom, purpose, reasons, repeated, type Lines } from '../src/core/neuf';
import exemples from '../scripts/qa/neuf.json';
import type { Game } from '../src/core/types';

const J = 86400, S = 'e4 c5 Bc4 e6 Nf3 d5 exd5 exd5 Bb5+ Nc6 Ne5 Bd7 Nxd7 Qxd7'.split(' ');
const mk = (id: string, t: number, bad = true) => ({ id, t, tc: 'rapid', color: 'b', res: 'L', opp: 'x', sans: S, wp: S.map((_, i) => i <= 11 ? 50 : bad ? 60 : 50).concat(bad ? 60 : 50) } as unknown as Game);
const lines = (): Lines => ({ best: ['d8b6', 'd1e2'], good: ['d8b6', 'd8c7'], reply: ['e5d7', 'd8d7'] });
const key = () => 'Bowdler|1', no = () => false;

describe('les erreurs qui reviennent', () => {
  it('trois fois, à une semaine d\'écart, et presque à chaque fois', () => {
    expect(repeated([mk('a', 0), mk('b', 3 * J), mk('c', 9 * J)], key, no, 9 * J).map(f => [f.move, f.hits.length, f.n])).toEqual([['Bd7', 3, 3]]);
    expect(repeated([mk('a', 0), mk('b', J), mk('c', 2 * J)], key, no, 9 * J)).toEqual([]);
    expect(repeated([mk('a', 0), mk('b', J), mk('c', 9 * J), mk('d', 1, false), mk('e', 2, false), mk('f', 3, false)], key, no, 9 * J)).toEqual([]);
    expect(repeated([mk('a', 0), mk('b', 3 * J), mk('c', 9 * J)], key, () => true, 9 * J)).toEqual([]); });
  it('la leçon : le bon coup qui revient, deux exemples, une question', () => {
    const f = repeated([mk('a', 0), mk('b', 3 * J), mk('c', 9 * J)], key, no, 9 * J)[0], l = lessonFrom(f, lines)!;
    expect(l.i[0].h).toBe('…Bd7 au lieu de …Qb6'); expect(l.i[0].s.map(s => s.k)).toEqual(['ko', 'ok', 'ko', 'ok']); expect(l.i[0].s[1].q).toEqual(['d8b6', 'd8c7']); expect(lessonFrom(f, lines, () => true)).toBeNull(); });
  it('sans raison commune, pas de leçon', () => { const f = repeated([mk('a', 0), mk('b', 3 * J), mk('c', 9 * J)], key, no, 9 * J)[0]; let k = 0; const alt = ['d8c7', 'g8e7', 'a7a6']; expect(lessonFrom(f, () => ({ best: [alt[k++]], good: [], reply: [] }))).toBeNull(); });
  it('les raisons se lisent sur l\'échiquier', () => {
    const g = new Chess(); for (const s of 'e4 c5 c3 Nf6 e5'.split(' ')) g.move(s);
    expect(reasons(g.fen(), 'Ng4', ['h2h3', 'g4h6']).get('chassée')).toMatch(/En g4, ton cavalier se fait chasser par h3/); expect(purpose(g.fen(), 'f6d5')).toMatch(/à l'abri/); expect(gesture('Nbxd7+')).toBe('Nd7'); });
  it('les exemples se jouent : chaque coup est légal', () => { for (const l of Object.values(exemples as any) as any[]) for (const y of l.i) { expect(y.r.length).toBeLessThan(130); for (const s of y.s) { const c = new Chess(); for (const m of `${s.h} ${s.m}`.trim().split(' ')) expect(c.move(m), `${l.t} ${m}`).toBeTruthy(); expect(s.t).not.toMatch(/undefined|NaN/); } } });
});
