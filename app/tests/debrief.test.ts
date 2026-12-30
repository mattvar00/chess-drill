import { describe, it, expect } from 'vitest';
import type { Game } from '../src/core/types';
import { causeOf, dayFacts, dayStory, dayWords, eloPath, lastDay, lostEarly, momentOf, whyLost } from '../src/core/debrief';
import { faultTheme } from '../src/core/analysis';
import { commentMove, reviewGame } from '../src/core/review';
import { Chess, tryMove } from '../src/core/chess';

const noon = new Date(2026, 11, 21, 12).getTime() / 1000;
const clock = (s: number) => `0:${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const G = (o: Partial<Game>): Game => ({ id: 'a', url: '', t: noon, tc: 'rapid', tcs: '600', rr: '', color: 'w', opp: 'x', oppElo: 1900, myElo: 1900, res: 'L', eco: '', sans: ['e4', 'e5', 'Nf3', 'Nc6'], clocks: [clock(598), clock(590), clock(595), clock(580)], nply: 4, a: { status: 'nobook', depth: 0 } as Game['a'], ...o });
const st = { acc: 80, loss: 1, blunder: 0, mistake: 0, inacc: 0, depth: 13 };

describe('le débrief', () => {
  it('prend toute la dernière journée, la plus récente d\'abord, sans le bullet ni les parties écartées', () => {
    const l = [G({ id: 'hier', t: noon - 86400 }), G({ id: 'matin', t: noon - 7200 }), G({ id: 'soir', t: noon + 7200 }), G({ id: 'bullet', tc: 'bullet', t: noon + 9000 }), G({ id: 'non', t: noon })];
    expect(lastDay(l, { non: 1 }).map(g => g.id)).toEqual(['soir', 'matin']); expect(lastDay([])).toEqual([]);
  });
  it('retient ta plus grosse perte si tu n\'as pas gagné, la plus grosse erreur adverse si tu as gagné', () => {
    const wp = [50, 52, 70, 30, 34];   // Blancs : 1…e5 donne 18 points, 2.Nf3 en rend 40
    expect(momentOf(G({ st, wp }))).toMatchObject({ ply: 2, mine: true, before: 70, after: 30, secs: 3 });
    expect(momentOf(G({ st, wp, res: 'W' }))).toMatchObject({ ply: 1, mine: false, before: 52, after: 70 });
    expect(momentOf(G({ st, wp, color: 'b' }))).toMatchObject({ ply: 1, mine: true, before: 48, after: 30, secs: 10 });
    expect(momentOf(G({ st, wp: [50, 51, 50, 51, 50] }))).toBeNull(); expect(momentOf(G({}))).toBeNull();
  });
  it('donne une seule raison à chaque défaite, la plus fréquente d\'abord', () => {
    const long = (v: number, k: number) => [...Array(20).fill(50), ...Array(k).fill(v)];
    const won = G({ id: 'w', st, wp: [50, 52, 85, 30, 34] }), one = G({ id: 'o', st, wp: [50, 52, 60, 30, 34] }), slow = G({ id: 's', st, wp: [50, 50, 45, 45, 38] }), time = G({ id: 't', st, rr: 'timeout', wp: [50, 52, 60, 58, 60] });
    expect([won, one, slow, time].map(causeOf)).toEqual(['gagnante', 'coup', 'usure', 'temps']);
    expect(causeOf(G({ st, wp: long(20, 12) }))).toBe('ouverture'); expect(causeOf(G({ st, wp: [50, 52, 60, 30, 34], res: 'D' }))).toBeNull(); expect(causeOf(G({}))).toBeNull();
    expect(whyLost([won, one, G({ id: 'o2', st, wp: [50, 52, 60, 30, 34] })]).map(x => [x.cause, x.games.length])).toEqual([['coup', 2], ['gagnante', 1]]);
  });
  it('raconte le trajet de la journée sans inventer', () => {
    const p = (a: number, l: [Game['res'], number][]) => { const day = l.map(([res, myElo], i) => G({ id: `${i}`, t: noon + i, res, myElo })).reverse(); return eloPath(day, [...day, G({ id: 'v', t: noon - 9, myElo: a })])!; };
    expect(p(1900, [['W', 1908], ['L', 1900]]).elo).toEqual([1900, 1908, 1900]);
    expect(dayStory(p(1900, [['W', 1908], ['L', 1900], ['L', 1892], ['L', 1884], ['L', 1876]]))).toBe('Quatre défaites de suite : de 1908 à 1876.');
    expect(dayStory(p(1900, [['L', 1892], ['L', 1884], ['L', 1876], ['W', 1884], ['W', 1892], ['W', 1900]]))).toBe('Tombé à 1876, remonté à 1900.');
    expect(dayStory(p(1900, [['W', 1908], ['L', 1900]]))).toBe('Parti de 1900, arrivé à 1900.'); expect(eloPath([], [])).toBeNull();
  });
  it('compte les positions gagnantes, et les grosses erreurs', () => {
    const day = [G({ id: '2', st, wp: [50, 52, 85, 30, 34], myElo: 1892 }), G({ id: '1', t: noon - 60, res: 'W', st, wp: [50, 50, 90, 90, 100], myElo: 1900 }), G({ id: '3', t: noon - 90 })];
    const f = dayFacts(day, [...day, G({ id: '0', t: noon - 86400, myElo: 1893 })]);
    expect(f).toMatchObject({ n: 3, w: 1, d: 0, l: 2, ready: 2, won: 2, kept: 1, costly: 1, elo: [1893, 1892] });
    expect(dayWords(f)).toEqual(['Gagnant dans 2 parties, tu en as gagné 1.', 'Une seule grosse erreur en 3 parties.']);
  });
  it('reconnaît une partie compromise dès l\'ouverture, pas une position gagnante rendue', () => {
    const sans = Array(30).fill('e4'), low = Array.from({ length: 31 }, (_, i) => (i < 10 ? 50 : 20)), won = low.map((w, i) => (i === 5 ? 85 : w));
    expect(lostEarly(G({ sans, st, wp: low }))).toBe(true); expect(lostEarly(G({ sans, st, wp: won }))).toBe(false); expect(lostEarly(G({ sans, st, wp: low, res: 'W' }))).toBe(false);
  });
});

describe('un échange n\'est pas une perte', () => {
  // les dames s'échangent en d5 : 1…Qxd5 2.exd5
  const fen = '4k3/8/8/3Q4/3qP3/8/8/4K3 b - - 0 1', m = tryMove(new Chess(fen), 'Qxd5')!;
  const before = { cp: 0, mate: null, best: 'd4e4', pv: ['d4e4'] }, after = { cp: 400, mate: null, best: 'e4d5', pv: ['e4d5'] };
  it('dans le type de la faute', () => { expect(faultTheme(fen, m, before, after)).not.toBe('Pièce déposée en prise'); });
  it('dans le commentaire de la revue', () => {
    const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Qxe5+', 'Nxe5'], c = new Chess(); for (const s of sans) c.move(s);
    const ev = sans.map(() => ({ c: 0, m: null, b: null as string | null, p: [] as string[] })).concat({ c: -900, m: null, b: null, p: [] }); ev[5] = { c: -900, m: null, b: 'c6e5', p: ['c6e5'] }; ev[4] = { c: 20, m: null, b: 'b1c3', p: ['b1c3'] };
    const A = reviewGame({ sans, color: 'w', clocks: [], tcs: '', a: { status: 'nobook', depth: 0 } as Game['a'], ev }), t = commentMove({ color: 'w', ev }, A, A.R[4], true);
    expect(t).toContain('n\'est pas assez défendue'); expect(t).toContain('8 points');   // une dame contre un pion : 8 points, pas 9
  });
});
