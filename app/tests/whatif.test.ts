import { describe, expect, it } from 'vitest';
import { filOf, playable, variantsOf } from '../src/core/trunk';
import { essaysOf, whatIfs } from '../src/core/whatif';
import { Chess, tryMove, uciToObj, fenKey } from '../src/core/chess';
import rep from '../src/data/repertoire.json';

const systems = (rep as unknown as { blocs: { systemes: { id: string }[] }[] }).blocs.flatMap(b => b.systemes.map(s => s.id));
describe('Et s\'il joue autre chose ?', () => {
  const each = (fn: (l: string, W: ReturnType<typeof whatIfs>, p: NonNullable<ReturnType<typeof playable>>, V: ReturnType<typeof variantsOf>, v: ReturnType<typeof variantsOf>[number], id: string) => void) => { for (const id of systems) { const V = variantsOf([id]); for (const v of V) for (const l of v.lines) { const p = playable(l); if (p) fn(l.line, whatIfs(l.line, v, V, [id], []), p, V, v, id); } } };
  it('chaque écart se joue, reste dans l\'idée, tombe après ton 3e coup, et la partie continue sur une vraie ligne', () => {
    let n = 0, lines = 0, withIf = 0;
    each((line, W, p, _V, v) => { lines++; if (W.length) withIf++;
      for (const w of W) { const g = new Chess(); for (let i = 0; i <= w.at; i++) { if (p.opp[i]) expect(tryMove(g, uciToObj(p.opp[i]!.uci))).toBeTruthy(); expect(tryMove(g, uciToObj(p.path[i].uci))).toBeTruthy(); }
        expect(w.at).toBeGreaterThanOrEqual(2); expect(v.lines.some(l => l.line === w.line && l.line !== line)).toBe(true); expect(p.opp[w.at + 1]?.uci).not.toBe(w.uci);
        expect(tryMove(g, uciToObj(w.uci)), `${line} ${w.san}`).toBeTruthy(); expect(fenKey(g.fen())).toBe(fenKey(w.card.fen)); expect(tryMove(g, uciToObj(w.card.uci))).toBeTruthy();
        for (const r of w.rest ?? []) { expect(tryMove(g, uciToObj(r.via.uci))).toBeTruthy(); expect(fenKey(g.fen())).toBe(fenKey(r.card.fen)); expect(tryMove(g, uciToObj(r.card.uci))).toBeTruthy(); } n++; } });
    console.log(`${lines} lignes, ${withIf} avec au moins un écart, ${n} écarts`);
    expect(withIf).toBeGreaterThan(lines / 2);
  });
  it('un écart déjà posé passe après les autres, et tes parties comptent', () => {
    let seen = 0; each((line, W, p, V, v, id) => { if (seen || W.length < 2) return; seen++;
      expect(whatIfs(line, v, V, [id], [], { [W[0].card.id]: 5 })[0].card.id).not.toBe(W[0].card.id);
      const last = W[W.length - 1], sans: string[] = []; for (let i = 0; i <= last.at; i++) { if (p.opp[i]) sans.push(p.opp[i]!.san); sans.push(p.path[i].san); } sans.push(last.san);
      expect(whatIfs(line, v, V, [id], [sans, sans, ['a3']]).find(w => w.card.id === last.card.id)!.met).toBe(2); });
    expect(seen).toBe(1);
  });
  it('les positions à reconnaître sont toutes dans le cours, avec leur réponse, et le coup tentant n\'est jamais la réponse', () => {
    for (const id of systems) { const F = filOf([id]); if (!F) continue; const V = variantsOf([id]); expect(V.slice(0, F.length).map(v => v.idea?.ch)).toEqual(F.map(f => f.ch));
      for (const v of V) if (v.idea) { const W = essaysOf(v, V, []); expect(W.length, v.name).toBe(v.idea.essais.length);
        for (const w of W) { const g = new Chess(); for (const m of w.sans!) expect(tryMove(g, m), w.sans!.join(' ')).toBeTruthy(); expect(tryMove(g, uciToObj(w.card.uci))).toBeTruthy(); for (const n of Object.keys(w.non ?? {})) { expect(n).not.toBe(w.card.san); expect(w.card.ok, n).not.toContain(n); } } } }
  });
  it('« en partie, tu avais joué » : la dernière fois que tu t\'es écarté du cours à cette position', () => {
    const V = variantsOf(['C5']), sans = [...V[0].idea!.essais[1].m.split(' '), 'Bxf7+'], w = essaysOf(V[0], V, [{ sans, t: 1766534400 }])[1];
    expect(w.mine).toMatch(/^7\.Bxf7\+, le 24 déc/); expect(w.card.san).toBe('Qb3');
  });
});
