import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import lecons from '../src/data/lecons.json';
import bilan from '../src/data/bilan.json';
import { openingTally, screens, type Lesson } from '../src/core/lecons';
import type { Game } from '../src/core/types';

const L = lecons as unknown as Record<string, Lesson>;
const play = (c: Chess, s?: string) => { for (const m of s ? s.split(' ') : []) c.move(m); return c; };

describe('les leçons de Progrès', () => {
  it('chaque étape raconte une vraie partie : tous les coups sont légaux, les flèches partent d\'une pièce', () => {
    for (const [k, l] of Object.entries(L)) for (const x of l.i) for (const s of x.s) {
      const c = play(new Chess(), s.h), at = c.fen(); if (s.q) { expect(c.turn(), k).toBe(k.endsWith('|0') ? 'w' : 'b'); for (const u of s.q) expect(() => new Chess(at).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: 'q' }), `${k} ${u}`).not.toThrow(); expect(s.m, k).toBeTruthy(); }
      play(c, s.m); for (const [m] of s.a ?? []) expect(c.get(m.slice(0, 2) as never), `${k} ${m} ${s.t.slice(0, 40)}`).toBeTruthy();
    }
  });
  it('les parties citées se rejouent', () => { for (const l of Object.values(L)) for (const x of l.i) for (const p of x.p) expect(() => play(new Chess(), p[2])).not.toThrow(); });
  it('aucune étape ne renvoie à un numéro de partie, et la règle tient en une phrase courte', () => { for (const l of Object.values(L)) for (const x of l.i) { expect(x.r.length).toBeLessThanOrEqual(215); for (const s of x.s) expect(s.t).not.toMatch(/parties? \d+(?! (sur|octobre|novembre|décembre))(?=[,. )])/); } });
  it('l\'index du bilan correspond aux leçons', () => { expect(Object.keys((bilan as any).lecons).sort()).toEqual(Object.keys(L).sort()); });
  it('les écrans : l\'accueil, chaque idée avec ses étapes et sa règle, la fin', () => { const l = L['Smith-Morra|1'], S = screens(l); expect(S[0].k).toBe('une'); expect(S[S.length - 1].k).toBe('fin'); expect(S.filter(x => x.k === 'regle').length).toBe(l.i.length); expect(S.length).toBe(2 + l.i.reduce((a, x) => a + x.s.length + 2, 0)); });
  it('le bilan ajoute les nouvelles rapides, et seulement elles', () => {
    const t0 = Date.parse((bilan as any).jusqua + 'Z') / 1000, last = (bilan as any).elo.at(-1)[1], g = (t: number, res: string, myElo: number, tc = 'rapid') => ({ id: String(t), t, res, myElo, tc, color: 'b' }) as unknown as Game, base = (bilan as any).parties['Londres|1'];
    const m = openingTally([g(t0 + 7200, 'L', last - 8), g(t0 + 9000, 'W', last), g(t0 - 5000, 'W', last), g(t0 + 9900, 'W', last, 'blitz')], () => 'Londres|1').get('Londres|1')!;
    expect(m).toEqual([base[0] + 2, base[1] + 1, base[2], base[3] + 1, base[4]]);
  });
  it('les fautes racontées tombent sur de vrais coups, et chaque règle dit pourquoi', () => {
    for (const [k, l] of Object.entries(L as any) as [string, any][]) for (const [i, y] of l.i.entries()) {
      for (const x of y.s) { const n = `${x.h ?? ''} ${x.m ?? ''}`.trim().split(' ').length; for (const [p, [z, v]] of Object.entries((x.e ?? {}) as Record<string, [string, number]>)) { expect(+p, k).toBeLessThanOrEqual(n); expect(z).toBe(v >= 20 ? '??' : v >= 10 ? '?' : '?!'); } }
      expect(y.w || /, (car|sinon|c’est|son|tu|ta|qui)|soutient|défend|garde/.test(y.r), `${k} ${i}`).toBeTruthy(); }
  });
});
