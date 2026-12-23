import { describe, expect, it } from 'vitest';
import { haul, isClear, reasonOf } from '../src/core/reason';
import { stepsBack } from '../src/app/nav';
import type { Fault } from '../src/core/analysis';
const f = (fen: string, played: string, refut: string, best: string, suite = '', wb = 60, wa = 20): Fault => ({ id: 'x', game: 'g', fen, side: fen.split(' ')[1] as 'w', ply: 40, theme: 'Tactique ratée', phase: 'finale', mat: 0, opp: '', date: '', result: 'L', move_no: 21, opening: '',
  best: { san: best, uci: '', score: '', desc: '', suite, reply: null }, played: { san: played, uci: '', score: '', wp_before: wb, wp_after: wa, refut } });
describe('la raison d\'une faute', () => {
  it('dit ce que tu perds, en pièces', () => { const r = reasonOf(f('4k3/8/8/3p4/8/4N3/8/4K2r w - - 0 1', 'Kd2', '1...d4 2.Nc4 Rh2+', 'Kf2'))!; expect(r?.you ?? '').not.toMatch(/points/); });
  it('une pièce laissée en prise', () => { const r = reasonOf(f('4k3/8/8/8/3r4/8/3N4/4K3 w - - 0 1', 'Nb3', '1...Rb4 2.Kd2 Rxb3', 'Nf3'))!; expect(r.you).toBe('tu perds un cavalier.'); expect(r.youLine).toEqual(['Nb3', 'Rb4', 'Kd2', 'Rxb3']); });
  it('un mat', () => { expect(reasonOf(f('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'h3', '1...h6', 'Ra8#', '', 100, 60))!.best).toBe('c\'est mat.'); });
  it('rien de concret : pas une question', () => { expect(reasonOf(f('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'Kd1', '1...Kd7', 'Kf2', '1...Kd7', 60, 40))).toBeNull(); expect(isClear(f('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'Kd1', '1...Kd7', 'Kf2', '1...Kd7', 80, 50))).toBe(false); });
  it('nomme un échange inégal', () => { expect(haul('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'b')).toBe('une tour'); expect(haul('4kb2/8/8/8/8/8/8/R3K3 w - - 0 1', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'b')).toBe('la qualité'); expect(haul('4kr2/8/8/8/8/8/8/Q3K3 w - - 0 1', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'b')).toBe('la dame contre une tour'); });
});
describe('revenir au bon endroit', () => {
  it('remonte à la page déjà ouverte', () => { const P = [{ h: '' }, { h: '#/progres' }, { h: '#/jouer?r=%23%2Fprogres' }]; expect(stepsBack(P, 2, '#/progres')).toBe(1); expect(stepsBack(P, 2, '#/')).toBe(2); expect(stepsBack(P, 2, '#/rep')).toBe(0); expect(stepsBack(P, 1, '#/jouer?r=#/progres')).toBe(0); });
});
