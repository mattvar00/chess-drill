import { describe, expect, it } from 'vitest';
import { forbidden, judge } from '../src/core/etsi';
import { Chess, tryMove } from '../src/core/chess';
const at = (fen: string, ...sans: string[]) => { const c = new Chess(fen); for (const s of sans) expect(tryMove(c, s), s).toBeTruthy(); return c.fen(); };
const ROS = 'r1bqk2r/3p1ppp/p2b1n2/1p2p3/3pPP2/1B1P4/PPPN2PP/R1BQ1RK1 b kq - 0 10';
describe('un coup interdit s\'explique', () => {
  it('la pièce clouée, sa partie du 31 décembre', () => { expect(forbidden(at(ROS, 'Bb7', 'fxe5', 'Bxe5', 'Bxf7+', 'Kxf7', 'Qh5+'), 'f6', 'h5')).toBe('Ton cavalier est cloué : s\'il bouge, sa tour f1 prend ton roi.'); });
  it('l\'échec qui reste', () => { expect(forbidden('4k3/8/8/8/8/8/4r3/R3K3 w - - 0 1', 'a1', 'a5')).toBe('Tu es en échec : sa tour e2 attaque toujours ton roi après ce coup.'); });
  it('le roi sur une case gardée, même derrière lui sur la ligne', () => { expect(forbidden('4r1k1/8/8/8/8/8/4K3/8 w - - 0 1', 'e2', 'e1')).toContain('sa tour e8 y arrive'); expect(forbidden('6k1/8/8/8/3p4/8/4K3/8 w - - 0 1', 'e2', 'e3')).toContain('son pion d4'); });
  it('se tait quand la pièce ne va pas là', () => { expect(forbidden(ROS, 'f6', 'a1')).toBe(''); expect(forbidden(ROS, 'd6', 'c7')).toBe(''); });
});
describe('un coup permis se juge à la mesure', () => {
  it('pire : ce qu\'il prend', () => { const f = at(ROS, 'Bb7', 'fxe5', 'Bxe5', 'Bxf7+', 'Kxf7', 'Qh5+'), m = tryMove(new Chess(f), 'g6')!, J = judge(f, m, ['h5e5', 'h8e8'], 19, 8); expect(J.verdict).toBe('pire'); expect(J.text).toContain('…'.slice(0, 0) + 'Qxe5'); expect(J.text).toContain('ton fou'); });
  it('le verdict vient des chances', () => { const f = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', m = tryMove(new Chess(f), 'Nc3')!; expect(judge(f, m, ['g8f6'], 54, 53).lead).toBe('Nc3 : ça tient'); expect(judge(f, m, ['g8f6'], 34, 33).lead).toBe('Nc3 : pas mieux'); expect(judge(f, m, ['g8f6'], 54, 30).verdict).toBe('pire'); });
});
