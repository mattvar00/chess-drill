import { describe, expect, it } from 'vitest';
import { judge, needed, type Depart, type Jeu } from '../src/core/preuve';
import base from '../src/data/preuve.json';

const B: Depart = { games: 438, tot: { n: 510, e: 290, k: 232, v: 118 }, fin: { n: 327, e: 171, k: 137, v: 76 } }, q = .53;
/** `n` parties de 3 réflexes attendus à 53 %, dont une part `f(i)` jouée. */
const G = (n: number, f: (i: number) => number, id = 'g'): Jeu[] => { let a = 0; return Array.from({ length: n }, (_, i) => [id + i, '2027-01-02T10:00', [10, 20, 60].map(ply => { a += f(ply); const hit = a >= 1 ? 1 : 0; a -= hit; return [ply, q, hit, 'Bg4'] as [number, number, number, string]; })]); };
const usual = q * .8, no = () => false;
describe('est-ce que ça marche', () => {
  it('ne conclut rien trop tôt', () => { expect(judge(B, G(10, () => usual), no).verdict).toBe('tot'); expect(judge(B, [], no).verdict).toBe('tot'); });
  it('rien n\'a changé : le dit, au même niveau qu\'avant', () => { const p = judge(B, G(400, () => usual), no); expect(p.verdict).toBe('non'); expect(p.all.sur100).toBeCloseTo(p.avant, 0); });
  it('une vraie baisse se voit, une hausse aussi', () => { expect(judge(B, G(300, () => usual * .6), no).verdict).toBe('oui'); expect(judge(B, G(300, () => usual * 1.4), no).verdict).toBe('pire'); });
  it('une copie qui vieillit n\'est pas un progrès', () => { expect(judge(B, G(600, () => usual * .89), no).verdict).toBe('non'); });
  it('le mérite ne va au Némésis que si le travaillé baisse plus que le reste', () => { const w = (_: string, __: string, ply: number) => ply < 46; const a = judge(B, G(300, ply => (ply < 46 ? usual * .5 : usual)), w); expect(a.grace).toBe(true); expect(a.fait!.sur100).toBeLessThan(a.reste!.sur100); const b = judge(B, G(300, () => usual * .6), w); expect(b.verdict).toBe('oui'); expect(b.grace).toBe(false); });
  it('le départ livré est complet, et le délai annoncé raisonnable', () => { const D = base as Depart; for (const b of [D.tot, D.fin]) { expect(b.k).toBeLessThan(b.n); expect(b.v).toBeGreaterThan(0); } expect(needed(D)).toBeGreaterThan(50); expect(needed(D)).toBeLessThan(600); });
});
