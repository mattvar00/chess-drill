import { describe, expect, it } from 'vitest';
import { briefing, nudge, planAt } from '../src/core/conseil';
import { filOf } from '../src/core/trunk';
import { Chess, tryMove } from '../src/core/chess';
const at = (s: string) => { const c = new Chess(); for (const m of s.split(' ')) if (!tryMove(c, m)) throw new Error(m); return c.fen(); }, L = filOf(['A6'])!;
describe('un conseil, sans jouer à ma place', () => {
  it('l\'idée du cours, seulement quand la position y est', () => { expect(planAt(L, 'd4 d5 Bf4 c5 e3 Nc6 c3'.split(' '))?.idee).toContain('b2'); expect(planAt(L, 'd4 d5 Bf4'.split(' '))).toBeNull(); expect(planAt(L, 'e4 e5 Nf3 Nc6'.split(' '))).toBeNull(); });
  it('avant la partie, l\'idée de la ligne qui vient', () => { expect(briefing(L, 'd4 d5 Bf4 c5 e3 Nc6 c3 Qb6'.split(' '))?.idee).toContain('…Qb6'); expect(briefing(null, [])).toBeNull(); });
  it('dit ce qui est attaqué, ce qu\'il menace, sinon où regarder, jamais le coup', () => {
    expect(nudge(at('e4 c5 c3 Nf6 e5'), 'f6d5', 'e5f6', null)).toBe('Ton cavalier f6 est attaqué. Où va-t-il, ou que joues-tu de plus fort ?');
    expect(nudge(at('d4 Nf6 c4 e5 dxe5 Ng4 e4 Nxe5 Nc3 Bc5 Nf3 Ng4'), 'd1c2', 'g4f2', null)).toBe('Il menace …Nxf2 : il prend ton pion f2 et attaque à la fois ta dame et ta tour. Que réponds-tu ?');
    expect(nudge(at('d4 d5 Bg5 c6 e3'), 'g8f6', null, null)).toBe('Une de tes pièces n\'est pas encore sortie.'); expect(nudge(at('d4 d5 Bf4'), 'c7c5', null, null)).toContain('centre'); });
});
