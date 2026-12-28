import { describe, expect, it } from 'vitest';
import { Chess, tryMove } from '../src/core/chess';
import { outcome, suitesOf, tell } from '../src/core/suite';
import rep from '../src/data/repertoire.json';
const B = (rep as unknown as { blocs: { side: 'w' | 'b'; systemes: { branches: { id: string; moves: { san: string }[] }[] }[] }[] }).blocs.flatMap(b => b.systemes.flatMap(s => s.branches.map(x => ({ ...x, side: b.side }))));
describe('le plan joué jusqu\'au bout', () => {
  it('chaque suite part de la fin de sa ligne, se joue, finit par ton coup, et une évaluation suit chaque coup', () => {
    let n = 0; for (const x of B) for (const s of suitesOf(x.id)) { n++; const g = new Chess(); let mine = 0; for (const m of x.moves) { if (g.turn() === x.side) mine = 1; else mine = 0; g.move(m.san); } if (!mine) g.undo();
      expect(g.turn(), x.id).not.toBe(x.side); expect(s.ev.length, x.id).toBe(s.sans.length); expect(s.sans.length % 2, x.id).toBe(0);
      let last = null; for (const [i, m] of s.sans.entries()) { if (i % 2) expect(typeof tell(g, m, last)).toBe('string'); last = tryMove(g, m); expect(last, `${x.id} ${m}`).toBeTruthy(); } expect(outcome(g, x.side, s.ev[s.ev.length - 1]).length).toBeLessThan(130); }
    expect(n).toBeGreaterThan(1);
  });
  it('dit ce que fait un coup : reprendre, prendre, attaquer, roquer', () => {
    const g = new Chess(); for (const m of ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4']) g.move(m); const last = g.history({ verbose: true }).at(-1)!;
    expect(tell(g, 'Nxd4', last)).toBe('Reprends du cavalier.'); expect(tell(g, 'Bc4', last)).toBe('Sors ton fou.');
    const h = new Chess(); for (const m of ['d4', 'd5', 'c4', 'dxc4', 'e4', 'Qd6']) h.move(m); expect(tell(h, 'e5', null)).toBe('Attaque sa dame.');
  });
  it('au bout : le roi, puis le dynamisme, seulement quand c\'est vrai sur l\'échiquier', () => {
    expect(outcome(new Chess('rnb1kb1r/pp3ppp/2p1pn2/q7/3P4/2N2N2/PPQ1BPPP/R1B2RK1 w - - 0 9'), 'w', 120)).toMatch(/son roi est resté au centre/i);
    expect(outcome(new Chess('r1b2rk1/pp3p2/2n1p3/8/3P4/2N2N2/PPQ2PPP/R3R1K1 w - - 0 15'), 'w', 150)).toMatch(/presque plus de pions devant lui|de plus|matériel/);
    expect(outcome(new Chess('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'w', 20)).toBe('Tout est calme : à toi de jouer.');
  });
});
