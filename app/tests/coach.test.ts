import { expect, it } from 'vitest';
import DATA from '../src/data/coach.json';
import { told, toldKey } from '../src/core/coach';
import { Chess, tryMove, uciToObj } from '../src/core/chess';
const L = Object.entries(DATA as Record<string, { cle: string; mal: string; bon: string; b: string }>);
it('chaque texte porte sur des coups possibles, et tient sur un téléphone', () => { expect(L.length).toBeGreaterThan(50); for (const [k, t] of L) { const [p, u] = k.split('|'), fen = `${p} - 0 1`; for (const x of [u, t.b]) expect(tryMove(new Chess(fen), uciToObj(x)), k).toBeTruthy(); expect(u).not.toBe(t.b);
  for (const s of [t.mal, t.bon]) { expect(s.split(' ').length, s).toBeLessThanOrEqual(26); expect(s).toMatch(/[.!]$/); } expect(t.cle.split(' ').length).toBeLessThanOrEqual(5); } });
it('se retrouve par la position et le coup, quel que soit le numéro du coup', () => { const [k] = L[0], [p, u] = k.split('|'); expect(told(`${p} - 5 40`, u)).toBeTruthy(); expect(toldKey(`${p} c3 0 1`, u)).toBe(k); expect(told(`${p} - 0 1`, 'a1a1')).toBeNull(); });
