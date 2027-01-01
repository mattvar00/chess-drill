import { describe, expect, it } from 'vitest';
import { bilan, cause, envie, IDEES, look, mayReflex, planOf, reflexOf, type Croise } from '../src/core/idees';
import { Chess, tryMove, uciOf } from '../src/core/chess';
import type { BotRec } from '../src/core/torpille';
import cas from '../../nemesis/idees/cas.json';
import verdict from '../../nemesis/idees/verdict.json';
import plans from '../../nemesis/idees/plans-exemples.json';

type Cas = { idee: string; partie: string; coup: number; fen: string; joue: string; punition: string };
const u = (fen: string, san: string) => uciOf(tryMove(new Chess(fen), san)!), after = (fen: string, san: string) => { const c = new Chess(fen); tryMove(c, san); return c.fen(); };
const NOM: Record<string, string> = { F: 'fou', G: 'garde', D: 'dame' }, vrais = (k: string) => (verdict as unknown as Record<string, { cases_true: { partie: string; coup: number }[] }>)[k].cases_true;
const rec = (t: number, ...idees: Croise[]): BotRec => ({ t, key: 'k', line: 'l', w: 50, redo: 0, idees }), x = (fell: boolean, p = .4): Croise => ({ id: 'garde', i: 20, san: 'Nd7', p, fell });
// le cavalier f6 garde d5 ; il part en h5, la dame prend d5
const FEN = '4k3/8/5n2/3p4/8/8/8/3QK3 b - - 0 1';

describe('mes idées', () => {
  it('reconnaît les cas confirmés par le second avis', () => { for (const k of ['F', 'G', 'D']) { const V = vrais(k), L = (cas as Cas[]).filter(c => c.idee === k && V.some(v => v.partie === c.partie && v.coup === c.coup)), ok = L.filter(c => reflexOf(c.fen, u(c.fen, c.joue), u(after(c.fen, c.joue), c.punition.split(' ')[0])) === NOM[k]);
    expect(L.length).toBeGreaterThan(10); expect(ok.length / L.length).toBeGreaterThan(.8); expect(ok.every(c => mayReflex(c.fen, u(c.fen, c.joue)))).toBe(true); } });
  it('reconnaît les plans gardés', () => { const P = { A: 'chasser', B: 'pousser', E: 'sauter' } as Record<string, string>; for (const p of plans as { plan: string; fen: string; bon: string }[]) expect(planOf(p.fen, u(p.fen, p.bon))).toBe(P[p.plan]); });
  it('ne nomme la cause que si la réponse l\'explique : sans elle, la moitié de la perte disparaît', () => {
    const m = u(FEN, 'Nh5'); expect(reflexOf(FEN, m, 'd1d5')).toBe('garde'); expect(cause(FEN, m, 50, [{ uci: 'd1d5', w: 30 }, { uci: 'e1e2', w: 48 }])).toEqual({ id: 'garde', loss: 20 });
    expect(cause(FEN, m, 50, [{ uci: 'd1d5', w: 30 }, { uci: 'e1e2', w: 32 }])).toBeNull(); expect(cause(FEN, m, 50, [{ uci: 'd1d5', w: 46 }])).toBeNull(); expect(cause(FEN, m, 50, [{ uci: 'd1h5', w: 20 }])).toBeNull(); });
  it('dit ce qui m\'attend, et ne demande rien au moteur pour un coup que je ne joue pas', async () => {
    let asked = 0; const R = async () => { asked++; return [{ uci: 'd1d5', w: 30 }, { uci: 'e1e2', w: 50 }]; }, L = [{ uci: 'e8e7', w: 50 }];
    expect(await look(FEN, [{ uci: 'f6h5', p: .4 }, { uci: 'e8e7', p: .5 }], L, R)).toMatchObject({ id: 'garde', san: 'Nh5', p: .4 }); expect(asked).toBe(1);
    expect(await look(FEN, [{ uci: 'f6h5', p: .05 }, { uci: 'e8e7', p: .9 }], L, R)).toBeNull(); expect(asked).toBe(1); });
  it('une idée évitée deux fois laisse la place ; une idée ratée revient', () => { const v = { id: 'garde' as const, san: 'Nd7', p: .5, loss: 12 }, e = (...R: BotRec[]) => envie(v, R);
    expect(envie(null)).toBe(0); expect(e(rec(2, x(true)), rec(1, x(false)))).toBeGreaterThan(e()); expect(e(rec(2, x(false)), rec(1, x(false)))).toBeLessThan(e()); });
  it('compte les fois où elle m\'attendait, pas celles que ma copie n\'avait pas prévues', () => { expect(bilan('garde', [rec(2, x(true), x(true, 0)), rec(1, x(false))])).toEqual({ n: 2, ok: 1 }); expect(IDEES.filter(i => !i.plan)).toHaveLength(4); });
});
