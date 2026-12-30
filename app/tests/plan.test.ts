import { describe, expect, it } from 'vitest';
import { Chess } from '../src/core/chess';
import exemples from '../scripts/qa/neuf.json';
import type { Lesson } from '../src/core/lecons';
import { planLesson, slideOf } from '../src/core/plan';
import type { Game } from '../src/core/types';
import { centile } from '../src/core/versus';

// une partie où les Blancs font du surplace pendant que d4 reste possible
const S = 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Nbd2 a6 Bb3 Ba7 h3 h6 a3 Be6 Bc2 Re8 Nh2 d5 Ng4 Nxg4 hxg4 Qh4 Nf3 Qxg4'.split(' ');
const mk = (loss: number, over: Partial<Game> = {}) => ({ id: 'x', t: 1e9, tc: 'rapid', color: 'w', res: 'L', opp: 'lui', sans: S, wp: [60, ...S.map((_, i) => 60 - loss * Math.max(0, Math.floor((i - 14) / 2)))], ...over } as unknown as Game);
describe('le plan oublié', () => {
  it('une position qui file sans gaffe', () => { expect(slideOf(mk(5))?.at).toHaveLength(6); expect(slideOf(mk(1))).toBeNull(); expect(slideOf(mk(20))).toBeNull(); });
  it('le coup qui restait possible, et rien quand il n\'y en a pas', () => {
    const s = slideOf(mk(5))!, L = planLesson(s, s.at.map((_, k) => k < 4 ? { good: ['d3d4'], best: ['d3d4'] } : null)); expect(L?.n).toBe(4); expect(L!.lesson.i[0].h + L!.lesson.i[0].i + L!.lesson.t).not.toMatch(/d4/); expect(L!.lesson.i[0].w).toMatch(/d4/);
    for (const x of L!.lesson.i[0].s) { const c = new Chess(); for (const m of `${x.h} ${x.m}`.split(' ')) expect(c.move(m)).toBeTruthy(); }
    expect(planLesson(s, s.at.map(() => null))).toBeNull(); });
  it('les exemples se lisent', () => { for (const l of Object.values(exemples as unknown as Record<string, Lesson>)) expect(l.i[0].i + l.i[0].r + l.i[0].w).not.toMatch(/undefined|NaN/); });
  it('le centile : 50 contre soi-même, plus haut quand je perds moins', () => { const g = (a: number, b: number) => mk(0, { wp: S.map((_, i) => 50 - (Math.ceil(i / 2) * a) + Math.floor(i / 2) * b).concat(50) }); expect(centile('ouverture', Array.from({ length: 30 }, () => g(1, 1)))).toBe(50); expect(centile('ouverture', Array.from({ length: 30 }, () => g(.5, 1)))!).toBeGreaterThan(90); });
});
