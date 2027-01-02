import { describe, expect, it } from 'vitest';
import { deepen } from '../src/core/change';
import type { Moment } from '../src/core/relecture';
import type { Ask } from '../src/core/verifie';
import cas from './change.json';

/** Trois erreurs vraies, avec les réponses de Stockfish notées une fois pour toutes. */
type Cas = { m: Moment; ko: string[]; avant: string; moteur: Record<string, [number, string]>; attendu: string[] };
const [menace, garde, nulle] = cas as unknown as Cas[], ask = (c: Cas): Ask => async f => { const r = c.moteur[f]; return r ? { w: r[0], pv: r[1].split(' ').filter(Boolean) } : null; };
const run = (c: Cas, a = ask(c), avant = c.avant, ms?: number[]) => deepen(c.m, { ko: c.ko, ok: [], tried: [] }, avant.split(' ').filter(Boolean), a, ms);
describe('la raison, quand la position baisse sans rien perdre', () => {
  it('il menaçait déjà ce coup', async () => { const P = await run(menace); expect(P.ids).toEqual(['deja']); expect(P.ko[1]).toBe('Il menaçait déjà ce coup, et le tien ne l\'arrête pas.'); });
  it('les échecs se répètent : nulle', async () => { expect((await run(nulle)).ids).toContain('nulle'); });
  it('le coup d\'avant : ce que ma pièce ne garde plus', async () => { const P = await run(garde); expect(P.ids).toEqual(['gardait']); expect(P.ko[P.ko.length - 1]).toBe('Ça commence au 14e coup : en g2, ta dame ne garde plus d3.'); expect((await run(garde, ask(garde), '')).ids).toEqual([]); });
  it('le moteur se tait, ou il est trop tard : rien de plus ne se dit', async () => { for (const c of [menace, garde]) { expect((await run(c, async () => null)).ko).toEqual(c.ko); expect((await run(c, ask(c), c.avant, [0, 0])).ko).toEqual(c.ko); } });
  it('remettre la pièce ne change rien : ce n\'est pas la cause', async () => { const flat: Ask = async f => { const r = garde.moteur[f]; return r ? { w: 30, pv: r[1].split(' ') } : { w: 30, pv: [] }; }; expect((await run(garde, flat)).ids).toEqual([]); });
  it('aucune raison ne donne le bon coup', () => { for (const c of cas as unknown as Cas[]) for (const t of c.attendu) expect(t).not.toContain(c.m.good!.san); });
});
