import { describe, it, expect, vi } from 'vitest';
vi.stubGlobal('location', { href: 'http://localhost/' });
const { pickMaia } = await import('../src/engine/maia');

const M = [{ uci: 'e2e4', p: 0.6 }, { uci: 'd2d4', p: 0.3 }, { uci: 'g1f3', p: 0.07 }, { uci: 'a2a4', p: 0.01 }];
describe('Maia : le choix du coup', () => {
  it('prévisible : toujours le coup le plus probable', () => { expect(pickMaia(M, true)!.uci).toBe('e2e4'); });
  it('réaliste : tiré selon les probabilités', () => {
    expect(pickMaia(M, false, 0.04, () => 0)!.uci).toBe('e2e4'); expect(pickMaia(M, false, 0.04, () => 0.7)!.uci).toBe('d2d4'); expect(pickMaia(M, false, 0.04, () => 0.99)!.uci).toBe('g1f3');
  });
  it('ne joue jamais un coup que presque aucun humain ne joue', () => { for (let i = 0; i < 200; i++) expect(pickMaia(M, false)!.uci).not.toBe('a2a4'); });
  it('garde un coup même si tous sont rares, et rend null sans coup', () => { expect(pickMaia([{ uci: 'h2h3', p: 0.01 }], false)!.uci).toBe('h2h3'); expect(pickMaia([], false)).toBeNull(); });
});
