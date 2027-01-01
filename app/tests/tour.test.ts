import { describe, expect, it } from 'vitest';
import { draw, emptyTour, lastTurn, played, queue, type Tour } from '../src/core/tour';
import type { BotRec } from '../src/core/torpille';

const L = ['a', 'b', 'c', 'd'].map(key => ({ key })), keys = L.map(x => x.key);
const rec = (key: string, t: number): BotRec => ({ key, t, line: '', w: 50, redo: 0 });

describe('la file ciblée', () => {
  it('sans passé, garde l\'ordre donné : la plus utile d\'abord', () => { expect(queue(L, emptyTour()).map(x => x.key)).toEqual(keys); });
  it('jouée, passée ou quittée, une ouverture retourne au bout', () => { let t = emptyTour(); const seen: string[] = []; for (let i = 0; i < 8; i++) { const x = queue(L, t)[0]; seen.push(x.key); t = played(t, x.key, 1000 + i); } expect(seen).toEqual([...keys, ...keys]); });
  it('une partie finie ailleurs compte aussi', () => { expect(queue(L, emptyTour(), [rec('a', 5)])[0].key).toBe('b'); expect(lastTurn('a', { vu: { a: 9 }, sac: [] }, [rec('a', 5)])).toBe(9); });
});
describe('au hasard', () => {
  const lap = (t: Tour, n: number, seed = 1) => { const out: string[] = []; let s = seed; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; const x = draw(L, () => 1, t, s / 2147483647)!; out.push(x.key); t = played(t, x.key, i, keys); } return out; };
  it('chacune sort une fois avant qu\'une autre ne revienne', () => { const o = lap(emptyTour(), 12); for (const k of [0, 4, 8]) expect([...o.slice(k, k + 4)].sort()).toEqual(keys); });
  it('jamais deux fois de suite la même, et pas toujours le même ordre', () => { const orders = new Set<string>(); for (let s = 1; s < 60; s++) { const o = lap(emptyTour(), 12, s * 7919); o.forEach((x, i) => { if (i) expect(x).not.toBe(o[i - 1]); }); orders.add(o.slice(0, 4).join()); } expect(orders.size).toBeGreaterThan(8); });
  it('sort plus souvent d\'abord celles qu\'on me joue souvent', () => { let n = 0; for (let i = 0; i < 1000; i++) if (draw(L, x => (x.key === 'a' ? 7 : 1), emptyTour(), i / 1000)!.key === 'a') n++; expect(n).toBe(700); });
  it('une partie ciblée ne vide pas le sac, et rien ne casse sans ouverture', () => { expect(played({ vu: {}, sac: ['b'] }, 'a', 1).sac).toEqual(['b']); expect(draw([], () => 1, emptyTour(), .5)).toBeUndefined(); expect(draw([L[0]], () => 1, { vu: {}, sac: ['a'] }, .5)?.key).toBe('a'); });
});
