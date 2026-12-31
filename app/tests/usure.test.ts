import { expect, it } from 'vitest';
import { story } from '../src/core/relecture';
import { plan, slide } from '../src/core/usure';
// le Némésis du 31 décembre 2026 dans la Londres : aucune faute, et 48 → 33 %
const S = 'd4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 Nbd2 O-O Bd3 a6 Qe2 b5 g4 Bb7'.split(' ');
const W = [50, 50, 50, 50, 49, 49, 48, 48, 48, 48, 47, 47, 44, 44, 40, 40, 37];
const seen = (i: number) => (i === 9 ? [{ uci: 'f6e4', w: 48 }, { uci: 'e8g8', w: 47 }] : i === 11 ? [{ uci: 'f6e4', w: 47 }] : i === 13 ? [{ uci: 'f6e4', w: 44 }, { uci: 'c7c5', w: 43 }] : i === 15 ? [{ uci: 'f6e4', w: 40 }] : null);
it('compte ce qui a fondu sans faute, et le coup qui revenait', () => { const s = slide(S, W, 'b', seen, [])!; expect([s.a, s.b]).toEqual([48, 37]); expect(s.lost).toBe(11); expect(s.pivot!.good!.san).toBe('Ne4'); expect(s.times).toBe(3); });
it('une erreur déjà relevée ne compte pas deux fois', () => { expect(slide(S, W, 'b', seen, [{ i: 13, kind: 'slip', loss: 6 } as never])).toBeNull(); });
it('se tait quand rien n\'a fondu', () => { expect(slide(S, W.map(() => 50), 'b', seen, [])).toBeNull(); });
it('le titre dit la glissade quand aucun coup n\'explique la moitié de la baisse', () => { const m = (i: number, loss: number) => ({ i, kind: 'slip', loss, san: 'a6' }) as never; expect(story([m(9, 7)], 33, 48).h).toBe('Pas de grosse erreur, mais tu as glissé de 48 à 33 %'); expect(story([m(9, 4), m(13, 6), m(19, 8)], 28, 50).h).toContain('glissé de 50 à 28'); expect(story([m(9, 14)], 33, 48).h).toContain('coûté cher'); expect(story([], 47, 50).h).toBe('Rien à reprendre'); });
it('dit ce qu\'il prépare', () => { expect(plan('r2q1rk1/1b2bpp1/p3pn1p/1p1p4/3P1PP1/3BPN2/PP1NQ2P/R3K1R1 w Q - 0 15', 'b', 'g4g5')).toContain('g5'); });
