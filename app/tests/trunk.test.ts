import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import rep from '../src/data/repertoire.json';
import { trunk, trunkOf, trunkOk, TRUNK_MIN } from '../src/core/trunk';
import type { Repertoire } from '../src/core/types';

const R = rep as unknown as Repertoire;
const lines = new Map(R.blocs.flatMap(b => b.systemes.flatMap(s => s.branches.map(br => [br.id, { br, sys: s.id, side: b.side }] as const))));
const move = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

describe('le tronc', () => {
  const all = trunk(0), T = trunk();
  it('une fiche par position, de la plus fréquente à la plus rare', () => {
    expect(T.length).toBeGreaterThan(150); expect(T.length).toBeLessThan(300);
    expect(new Set(all.map(c => c.id)).size).toBe(all.length);
    expect(T.every(c => c.p >= TRUNK_MIN)).toBe(true);
    expect(T.map(c => c.p)).toEqual([...T.map(c => c.p)].sort((a, b) => b - a));
  });
  it('chaque fiche : c\'est à toi de jouer, ton coup est légal et c\'est celui du cours', () => {
    for (const c of all) {
      expect(new Chess(c.fen).turn(), c.id).toBe(c.side);
      expect(move(c.fen, c.uci).san, c.id).toBe(c.san);
      const l = lines.get(c.line); expect(l, c.line).toBeTruthy(); expect(l!.side).toBe(c.side);
      expect(l!.br.moves[c.k].uci, `${c.line}:${c.k}`).toBe(c.uci);
      expect(lines.has(c.line) && [...lines.values()].some(x => x.sys === c.sys), c.sys).toBe(true);
    }
  });
  it('chaque fiche a une idée courte, et ses coups tolérés et ses réponses adverses sont légaux', () => {
    for (const c of all) {
      expect(c.idea.length, c.id).toBeGreaterThan(5); expect(c.idea[0], c.idea).toBe(c.idea[0].toUpperCase());
      for (const u of c.ok) { expect(() => move(c.fen, u), c.id).not.toThrow(); expect(u).not.toBe(c.uci); }
      const after = new Chess(c.fen); after.move({ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4) });
      for (const r of c.reps) { expect(move(after.fen(), r.uci).san, c.id).toBe(r.san); expect(r.p).toBeGreaterThanOrEqual(8); }
    }
  });
  it('un coup du cours ou un coup qui le vaut compte comme bon', () => {
    const c = T.find(x => x.ok.length)!; expect(trunkOk(c, c.uci)).toBe(true); expect(trunkOk(c, c.ok[0])).toBe(true); expect(trunkOk(c, 'a1a1')).toBe(false);
  });
  it('les fiches d\'un cours sont rangées dedans', () => { const s = T[5].sys; expect(trunkOf(s).length).toBeGreaterThan(0); expect(trunkOf(s).every(c => c.sys === s)).toBe(true); });
});
