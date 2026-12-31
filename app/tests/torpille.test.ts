import { describe, it, expect } from 'vitest';
import { criticals, lastNote, program, route, trap, type Family } from '../src/core/torpille';
import { valuesOf } from '../src/core/trunk';
import gifts from '../src/data/cadeaux.json';
import prepared from '../src/data/critiques.json';
import { critiques } from '../scripts/critiques';
import { Chess, fenKey } from '../src/core/chess';

const F: Family[] = [{ key: 'B2', name: 'Sveshnikov', sys: ['B2'], side: 'b', games: 30, exit: 45 }, { key: 'C5', name: 'Gambit Dame accepté', sys: ['C5'], side: 'w', games: 20, exit: 50 }, { key: 'B1', name: 'Taimanov', sys: ['B1'], side: 'b', games: 0, exit: null }];
describe('la torpille', () => {
  it('prend les lignes où il joue juste, la plus exigeante d\'abord', () => { const T = criticals(['B2']), V = valuesOf(['B2']); expect(T.length).toBeGreaterThan(5); expect(T.every(t => !V.get(t.id)?.slip)).toBe(true); expect(T[0].moves).toBeGreaterThanOrEqual(15); expect(T[0].hard).toBeGreaterThan(8); });
  it('le Némésis ne fait pas de cadeau : ses lignes s\'arrêtent avant un coup trop faible', () => { for (const L of Object.values(prepared as unknown as Record<string, [string, number, number, number][]>)) for (const [id, , , ply] of L) { expect(ply, id).toBeLessThanOrEqual((gifts as Record<string, number>)[id] ?? 999); expect(ply).toBeGreaterThanOrEqual(12); } });
  it('les lignes préparées sont celles du cours d\'aujourd\'hui (sinon : npx tsx scripts/critiques.ts)', () => { expect(prepared).toEqual(critiques()); });
  it('ne propose que des ouvertures que je joue, et change de ligne quand la première est tenue', () => { const P = program(F); expect(P.map(p => p.fam.key).sort()).toEqual(['B2', 'C5']); const s = P.find(p => p.fam.key === 'B2')!, Q = program(F, [{ t: Date.now(), key: 'B2', line: s.target.id, w: 60, redo: 0 }]).find(p => p.fam.key === 'B2')!; expect(Q.target.id).not.toBe(s.target.id); });
  it('retrouve sa ligne après une transposition', () => { const r = route(['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Nf3'], 'b'), c = new Chess(); for (const m of ['d4', 'e6', 'c4', 'd5', 'Nc3', 'Nf6']) c.move(m); expect(r.get(fenKey(c.fen()))).toBe('Nf3'); });
  it('mesure un piège : ce que mon niveau y perd, et combien trouvent', () => { const t = trap([{ uci: 'a', p: .7 }, { uci: 'b', p: .3 }], [{ uci: 'b', w: 50 }, { uci: 'a', w: 30 }]); expect(t.loss).toBeCloseTo(14); expect(t.find).toBeCloseTo(.3); expect(trap([], [])).toEqual({ loss: 0, find: 1 }); });
  it('garde la dernière leçon', () => { expect(lastNote([{ t: 1, key: 'B2', line: 'x', w: 40, redo: 1, note: 'a' }, { t: 2, key: 'B2', line: 'y', w: 40, redo: 0 }], 'B2')).toBe('a'); expect(lastNote([], 'B2')).toBe(''); });
});
