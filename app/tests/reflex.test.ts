import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import trunk from '../src/data/trunk.json';
import data from '../src/data/reflexes.json';
import { reflexOf, trapText } from '../src/core/reflex';
describe('les pièges du cours', () => {
  const cards = new Map((trunk as unknown as { cards: { id: string; fen: string; uci: string; ok?: string[] }[] }).cards.map(c => [c.id, c]));
  it('un piège est un vrai coup, qui n\'est jamais accepté par le cours, avec une vraie réponse', () => {
    const ids = Object.keys(data); expect(ids.length).toBeGreaterThan(20);
    for (const id of ids) { const c = cards.get(id)!, r = reflexOf(id)!; expect(c, id).toBeTruthy(); expect([c.uci, ...(c.ok ?? [])]).not.toContain(r.uci);
      const g = new Chess(c.fen); expect(g.move(r.san).san).toBe(r.san); expect(g.move(r.reply).san).toBe(r.reply); if (/mater/.test(r.why)) expect(r.reply.length).toBeGreaterThan(2); expect(trapText(r).length).toBeLessThan(120); }
  });
  it('ailleurs, le coach se tait', () => { expect(reflexOf('inconnue')).toBeUndefined(); });
});
