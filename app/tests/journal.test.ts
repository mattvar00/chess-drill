import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { dueCards, foldCards, lineEvents, linePositions, seedFromBranch, seedFromFault, type Ev } from '../src/core/journal';
import { getJournal, putJournal, _resetForTests } from '../src/storage/db';
import rep from '../src/data/repertoire.json';
import type { Repertoire, RepMove } from '../src/core/types';

const DAY = 864e5;
const mv = (...u: string[]): RepMove[] => u.map(x => ({ uci: x, san: x }));
const A = mv('e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4'), B = mv('e2e4', 'c7c5', 'g1f3', 'b8c6', 'd2d4');
const ev = (k: string, t: number, r: 0 | 1 | 2, o: Partial<Ev> = {}): Ev => ({ id: `${k}-${t}`, t, k, uci: 'e2e4', r, src: 'cours', ref: 'x', ...o });

describe('journal', () => {
  it('une variante donne une position par coup à trouver, pour le bon camp', () => {
    expect(linePositions(A, 'w').map(p => p.ply)).toEqual([0, 2, 4]);
    expect(linePositions(A, 'b').map(p => [p.ply, p.uci])).toEqual([[1, 'c7c5'], [3, 'd7d6']]);
  });
  it('ne note que les coups réellement cherchés', () => {
    const e = lineEvents('A', A, 'w', ['ok', undefined, 'ok', undefined, 'bad'], 2, 1000);
    expect(e.map(x => x.r)).toEqual([2, 0]); expect(e.every(x => x.src === 'cours' && x.ref === 'A' && x.t === 1000)).toBe(true);
    expect(new Set(e.map(x => x.id)).size).toBe(2);
  });
  it('deux variantes qui passent par la même position partagent une seule carte', () => {
    const cards = foldCards([...lineEvents('A', A, 'w', ['ok', , 'ok', , 'ok'], 0, 1000), ...lineEvents('B', B, 'w', ['ok', , 'ok', , 'ok'], 0, 2000)]);
    expect(cards.size).toBe(4);   // départ, après 1...c5, puis deux positions différentes au 3e coup
    const start = cards.get(linePositions(A, 'w')[0].k)!; expect(start.reps).toBe(2); expect(start.moves).toEqual(['e2e4']);
  });
  it('un coup trouvé éloigne la révision, un coup raté la rapproche', () => {
    const ok = foldCards([ev('p', 0, 2), ev('p', 3 * DAY, 2)]).get('p')!, ko = foldCards([ev('p', 0, 2), ev('p', 3 * DAY, 0)]).get('p')!;
    expect(ok.due - 3 * DAY).toBeGreaterThan(5 * DAY); expect(ko.due - 3 * DAY).toBeLessThan(3 * DAY); expect(ko.lapses).toBe(1);
    expect(ok.stab).toBeGreaterThan(ko.stab);
  });
  it("l'ordre d'arrivée ne change rien : deux appareils obtiennent les mêmes cartes", () => {
    const evs = [ev('p', 0, 2), ev('p', DAY, 0), ev('q', 2 * DAY, 1), ev('p', 5 * DAY, 2)];
    const obj = (l: Ev[]) => Object.fromEntries(foldCards(l));
    expect(obj([...evs].reverse())).toEqual(obj(evs)); expect(obj([...evs, evs[1], { ...evs[0], s: 1 }])).toEqual(obj(evs));
    expect(foldCards(evs).get('p')!.reps).toBe(3);
  });
  it("reprend l'ancienne progression : l'intervalle devient la stabilité, la plus longue si plusieurs variantes passent par la position", () => {
    const s = { clean: 3, runs: 4, last: 10 * DAY, due: 30 * DAY, ivl: 20, ease: 2.5, fails: 0 };
    const evs = [...seedFromBranch('A', A, 'w', s), ...seedFromBranch('B', B, 'w', { ...s, ivl: 4, last: 12 * DAY })];
    expect(evs).toHaveLength(6); expect(seedFromBranch('A', A, 'w', { ...s, runs: 0 })).toEqual([]);
    const cards = foldCards(evs), start = cards.get(linePositions(A, 'w')[0].k)!;
    expect(start.stab).toBe(20); expect(start.srcs).toEqual(['import']);
    expect(cards.get(linePositions(B, 'w')[2].k)!.stab).toBe(4);
    // identifiants stables : reprendre deux fois (deux appareils) ne crée pas de doublon
    expect(seedFromBranch('A', A, 'w', s).map(e => e.id)).toEqual(['imp:A:0', 'imp:A:2', 'imp:A:4']);
    // puis un vrai passage prend le relais
    const after = foldCards([...evs, ...lineEvents('A', A, 'w', ['ok', , 'ok', , 'ok'], 0, 31 * DAY)]).get(linePositions(A, 'w')[0].k)!;
    expect(after.stab).toBeGreaterThan(20); expect(after.srcs.sort()).toEqual(['cours', 'import']);
  });
  it('reprend une faute déjà travaillée', () => {
    const [e] = seedFromFault('g1:12', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'e2e4', { reps: 2, done: true, ivl: 7, last: DAY });
    expect(e).toMatchObject({ id: 'imp:g1:12', src: 'import', ivl: 7, r: 2 }); expect(seedFromFault('x', e.k, 'e2e4', {})).toEqual([]);
  });
  it('les cartes dues sortent les plus en retard d’abord', () => {
    const c = foldCards([ev('a', 0, 2), ev('b', DAY, 2), ev('c', 0, 2), ev('c', 3 * DAY, 2), ev('c', 20 * DAY, 2)]);
    expect(dueCards(c, 10 * DAY).map(x => x.k)).toEqual(['a', 'b']);
  });
  it('tout le répertoire se découpe en cartes, bien moins nombreuses que les coups', () => {
    const R = rep as unknown as Repertoire; let moves = 0; const keys = new Set<string>();
    for (const b of R.blocs) for (const s of b.systemes) for (const br of s.branches) for (const p of linePositions(br.moves, b.side)) { moves++; keys.add(p.k); }
    expect(keys.size).toBeGreaterThan(500); expect(keys.size).toBeLessThan(moves * 0.6);
  });
  it('se garde sur l’appareil, et une ligne reçue deux fois ne fait pas de doublon', async () => {
    _resetForTests(); await putJournal([ev('p', 1, 2), ev('q', 2, 0)]); await putJournal([{ ...ev('p', 1, 2), s: 1 }]);
    const all = await getJournal(); expect(all).toHaveLength(2); expect(all.find(e => e.k === 'p')!.s).toBe(1);
  });
});
