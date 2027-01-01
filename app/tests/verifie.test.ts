import { describe, expect, it } from 'vitest';
import { Chess, tryMove, uciOf } from '../src/core/chess';
import type { Moment } from '../src/core/relecture';
import { prove, type Ask } from '../src/core/verifie';

/** Un moteur de papier : les réponses de Stockfish notées d'avance, par position. */
const paper = (fen: string, book: Record<string, [number, string]>): Ask => { const M = new Map(Object.entries(book).map(([k, [w, pv]]) => { const c = new Chess(fen); for (const s of k.split(' ').filter(Boolean)) { if (s === '--') { const p = c.fen().split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; c.load(p.join(' ')); } else expect(tryMove(c, s), `${k} : ${s}`).toBeTruthy(); } return [c.fen().split(' ').slice(0, 2).join(' '), { w, pv: pv ? pv.split(' ') : [] }]; })); return async f => M.get(f.split(' ').slice(0, 2).join(' ')) ?? null; };
const moment = (fen: string, bad: string, good: string, reply: string, wb: number, wa: number, line = ''): Moment => { const b = tryMove(new Chess(fen), bad)!, g = tryMove(new Chess(fen), good)!; return { i: 37, kind: 'miss', fen, prev: null, san: b.san, uci: uciOf(b), good: { uci: uciOf(g), san: g.san, text: '' }, wb, wa, loss: wb - wa, find: null, why: '', reply: reply.split(' '), line: [uciOf(g), ...line.split(' ').filter(Boolean)], me: null, level: null }; };
const E7 = 'r3kb1r/7p/p3b1p1/1pp1NpB1/4n1P1/5B2/PP3P1P/R2R2K1 b kq - 1 19';
const PV = 'g4f5 e4g5 f3c6 e8f8 f5e6 a8d8 c6d7 d8b8';

describe('une explication se prouve avant de s\'afficher', () => {
  it('son fou en e7 : « je peux juste reprendre là ? » a sa réponse, pour les deux reprises', async () => {
    const P = (await prove(moment(E7, 'Be7', 'Rc8', PV, 52, 34), paper(E7, { 'Be7 gxf5 gxf5': [27, 'f3h5 e8f8 g5h6 f8g8'], 'Be7 gxf5 Bxf5': [30, 'g5e7 e8e7 d1e1 e4g5 f3a8 h8a8 h2h4 g5f3'] })))!, t = P.ko.join(' ');
    expect(P.ko[0]).toBe('Il répond gxf5.'); expect(t).toContain('Tu reprends avec ton pion ? Bh5+ chasse ton roi'); expect(t).toMatch(/Avec ton fou \? Bxe7 suit, et tu perds /); expect(t).not.toContain('prend ton fou e7.'); expect(P.tried.map(x => x.san)).toEqual(['gxf5', 'Bxf5']);
    expect(P.ok).toEqual(['…Rc8 sort ta tour de a8, où Bc6+ l\'attaquait.']);
  });
  it('une reprise qui marche n\'a pas d\'objection', async () => { const P = (await prove(moment(E7, 'Be7', 'Rc8', PV, 52, 34), paper(E7, { 'Be7 gxf5 gxf5': [51, ''], 'Be7 gxf5 Bxf5': [30, ''] })))!; expect(P.ko.join(' ')).not.toMatch(/reprends avec ton pion \?|Si tu reprends/); });
  it('sans réponse du moteur, rien d\'inventé : la mesure seule', async () => { const P = (await prove(moment(E7, 'Be7', 'Rc8', 'g4f5', 52, 34), async () => null))!; expect(P.ko.join(' ')).toContain('Ta position baisse : 52 % avant, 34 % après.'); expect(P.ko.join(' ')).not.toContain('reprends'); });
  it('une attaque ne se dit que si elle menace vraiment', async () => {
    const f = 'r2q1rk1/ppp2ppp/2n2n2/3p4/3P4/2N2N2/PPP2PPP/R1BQ1RK1 w - - 0 9', m = moment(f, 'a3', 'Bg5', 'f6g4', 52, 40);
    const real = (await prove(m, paper(f, { 'a3 Ng4 --': [20, 'g4f2 f1f2'] })))!, none = (await prove(m, paper(f, { 'a3 Ng4 --': [39, 'h7h6'] })))!; expect(none.ko[0]).toBe('Il répond …Ng4.'); expect(real.ko[0]).toMatch(/^Il répond …Ng4/);
  });
  it('un mat manqué se dit en premier', async () => { const f = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', m = moment(f, 'h3', 'Ra8#', 'h7h6', 100, 60); m.good!.text = 'C\'est mat.'; const P = (await prove(m, async () => null))!; expect(P.ko).toEqual(['Tu avais mieux : un mat.']); expect(P.ok[0]).toContain('c\'est mat'); });
  it('une pièce clouée ne peut pas reprendre', async () => { const f = 'r2qkbnr/ppp2ppp/2n5/3pp3/Q5b1/2P2N2/PP1PBPPP/RNB1K2R w KQkq - 0 1', g = new Chess(f); tryMove(g, 'Nxe5'); const b = 'r2qkbnr/ppp2ppp/2n1b3/3pp3/Q7/2P2N2/PP1PBPPP/RNB1K2R b KQkq - 0 1'; const P = (await prove(moment(b, 'Bg4', 'Bd7', 'f3e5', 55, 34), async () => null))!; expect(P.ko.join(' ')).toContain('Tu ne peux pas reprendre : ton cavalier est cloué par sa dame a4.'); });
});
