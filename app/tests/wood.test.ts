import { describe, it, expect } from 'vitest';
import type { Fault } from '../src/core/analysis';
import { drop, ageDays, themeHint } from '../src/core/wood';

const NOW = Date.UTC(2026, 10, 13, 12);
const F = (id: string, date: string, before: number, after: number): Fault => ({ id, game: id, fen: '', side: 'w', ply: 10, theme: 'Coup calme', phase: 'milieu de partie', mat: 0, opp: 'x', date, result: 'L', move_no: 6, opening: '',
  best: { san: 'Nf3', uci: 'g1f3', score: '+0.5', desc: '', suite: '', reply: null }, played: { san: 'a3', uci: 'a2a3', score: '-2.0', wp_before: before, wp_after: after, refut: '' } });
const faults = [F('old', '2026.09.01', 60, 20), F('recent', '2026.11.12', 55, 35)];

describe('une faute', () => {
  it('mesure le coût et l\'âge', () => { expect(drop(faults[0])).toBe(40); expect(ageDays(faults[1], NOW)).toBe(1); });
  it('l\'indice du thème', () => { expect(themeHint('inconnu')).toMatch(/Échecs/); });
});
