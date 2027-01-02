import { describe, expect, it } from 'vitest';
import { rule, type Moment } from '../src/core/relecture';
import { Chess, tryMove, uciOf } from '../src/core/chess';
import { phrases } from '../src/ui/faute';

/** De vraies erreurs : la position, mon coup, sa réponse, le bon coup et l'explication prouvée. */
const M = (fen: string, san: string, rep: string, good: string, ko: string[], why = ''): Moment => { const c = new Chess(fen), m = tryMove(c, san)!, r = tryMove(c, rep)!, g = tryMove(new Chess(fen), good)!;
  return { i: 20, kind: 'miss', fen, prev: null, san, uci: uciOf(m), good: { uci: uciOf(g), san: good, text: why }, wb: 60, wa: 30, loss: 30, find: null, why: '', reply: [uciOf(r)], line: [], me: null, level: null, proof: { ko, ok: [] } }; };
const H6 = 'r4r1k/ppp4p/3b2pN/4p2n/2B1Pq1P/8/PPP2PQ1/R4R1K w - - 0 23', PION = 'rn1q3r/pbp2Q1p/1p1p3k/3P3B/8/B1n1P3/P4PPP/R4RK1 w - - 0 18';
describe('la règle à retenir', () => {
  it('une pièce déjà en prise', () => expect(rule(M(H6, 'Qg4', 'Qxh6', 'Ng4', ['Il répond …Qxh6 : il prend ton cavalier h6.', 'Tu perds un cavalier.']))).toBe('Avant ton plan, regarde ce qu\'il peut déjà prendre.'));
  it('une reprise qui échoue', () => expect(rule(M(PION, 'Bb2', 'Bxd5', 'e4', ['Il répond …Bxd5.', 'Si tu reprends, …Nxd5 prend ta dame d5.']))).toBe('Une pièce est défendue ? Vérifie que tu peux vraiment reprendre.'));
  it('ce qui commence au coup d\'avant n\'accuse pas le coup d\'ici', () => expect(rule(M(H6, 'Qg4', 'Qxh6', 'Ng4', ['Tu perds un cavalier.', 'Ça commence au 22e coup : en g2, ta dame ne garde plus h6.']))).not.toContain('gardait'));
  it('sans raison prouvée, rien à retenir', () => expect(rule(M(H6, 'Qg4', 'Qxh6', 'Ng4', ['Il répond …Qxh6.', 'Ta position baisse : 60 % avant, 30 % après.']))).toBe(''));
  it('jamais le coup d\'ici : elle doit servir ailleurs', () => { for (const r of [rule(M(H6, 'Qg4', 'Qxh6', 'Ng4', ['Tu perds un cavalier.'])), rule(M(PION, 'Bb2', 'Bxd5', 'e4', ['Si tu reprends, …Nxd5 prend ta dame d5.']))]) expect(r).not.toMatch(/[a-h][1-8]/); });
  it('« il reprend » se dit une fois', () => expect(phrases(['Il répond …exd5 : il reprend.', 'Ta position baisse : 50 % avant, 35 % après.'])).toBe('Son pion reprend en d5, et ta position baisse.'));
});
