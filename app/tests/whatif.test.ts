import { describe, expect, it } from 'vitest';
import { openingLines, playable } from '../src/core/trunk';
import { whatIfs } from '../src/core/whatif';
import { Chess, tryMove, uciToObj, fenKey } from '../src/core/chess';
import rep from '../src/data/repertoire.json';

const systems = (rep as unknown as { blocs: { systemes: { id: string }[] }[] }).blocs.flatMap(b => b.systemes.map(s => s.id));
describe('Et s\'il joue autre chose ?', () => {
  it('chaque écart se joue sur l\'échiquier et mène à la position dont on connaît la réponse', () => {
    let n = 0, lines = 0, withIf = 0;
    for (const id of systems) for (const l of openingLines([id])) { const p = playable(l); if (!p) continue; lines++; const W = whatIfs(p.path, p.opp, [id], []); if (W.length) withIf++;
      for (const w of W) { const g = new Chess(); for (let i = 0; i <= w.at; i++) { if (p.opp[i]) expect(tryMove(g, uciToObj(p.opp[i]!.uci))).toBeTruthy(); expect(tryMove(g, uciToObj(p.path[i].uci))).toBeTruthy(); }
        expect(tryMove(g, uciToObj(w.uci)), `${l.line} ${w.san}`).toBeTruthy(); expect(fenKey(g.fen())).toBe(fenKey(w.card.fen)); expect(tryMove(g, uciToObj(w.card.uci))).toBeTruthy();
        expect(p.opp[w.at + 1]?.uci).not.toBe(w.uci); n++; } }
    console.log(`${lines} lignes, ${withIf} avec au moins un écart, ${n} écarts`);
    expect(withIf).toBeGreaterThan(lines / 2);
  });
  it('un écart déjà posé passe après les autres, et tes parties comptent', () => {
    for (const id of systems) for (const l of openingLines([id])) { const p = playable(l); if (!p) continue; const W = whatIfs(p.path, p.opp, [id], []); if (W.length < 2) continue;
      expect(whatIfs(p.path, p.opp, [id], [], { [W[0].card.id]: 5 })[0].card.id).not.toBe(W[0].card.id);
      const last = W[W.length - 1], sans: string[] = []; for (let i = 0; i <= last.at; i++) { if (p.opp[i]) sans.push(p.opp[i]!.san); sans.push(p.path[i].san); } sans.push(last.san);
      expect(whatIfs(p.path, p.opp, [id], [sans, sans, ['a3']]).find(w => w.card.id === last.card.id)!.met).toBe(2); return; }
  });
});
