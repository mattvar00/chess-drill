import { expect, it } from 'vitest';
import { punish, troubles, type Moment } from '../src/core/relecture';
// sa partie du 31 décembre 2026, dans la Rossolimo : la démonstration s'arrêtait sur le sacrifice, un coup avant l'échec qui le rembourse
const FEN = 'r1bqk2r/3p1ppp/p2b1n2/1p2p3/3pPP2/1B1P4/PPPN2PP/R1BQ1RK1 b kq - 0 10', PV = 'f4e5 d6e5 b3f7 e8f7 d1h5 f7e6 h5f5 e6d6 d2f3 h8e8 f3e5'.split(' ');
it('va jusqu\'au coup qui rembourse le sacrifice', () => { const p = punish(FEN, 'Bb7', PV); expect(p.steps[p.key].san).toBe('Qh5+'); expect(p.steps[p.key].hit).toEqual(['f7', 'e5']); expect(p.steps[p.steps.length - 1].text).toBe('Ton roi va en e6 pour garder ton fou e5.'); expect(p.end).toContain('à découvert, au centre'); });
it('ne parle pas d\'une fourchette que je peux prendre', () => { const T = troubles({ i: 19, kind: 'miss', fen: FEN, san: 'Bb7', reply: PV, why: '', wb: 35, wa: 19 } as unknown as Moment); expect(T[0]).toBe('Il répond fxe5 : il prend ton pion e5.'); expect(T.slice(1)).toEqual(['Deux coups plus loin, Qh5+ attaque à la fois ton roi et ton fou.', 'Ton roi n\'avait pas roqué.']); });
it('sans suite nette, montre au moins ses premiers coups', () => { const p = punish('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'a3', ['e7e5', 'c2c4', 'g8f6', 'b1c3', 'd7d5']); expect(p.key).toBe(-1); expect(p.steps).toHaveLength(4); expect(p.end).toBe(''); });
