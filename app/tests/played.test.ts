import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import rep from '../src/data/repertoire.json';
import type { PosState, Repertoire } from '../src/core/types';
import { courseLines, type CourseLine } from '../src/core/trunk';
import { meetings, slipOf, withGames, type Meet } from '../src/core/played';
import { cardStatus } from '../src/core/trunk';

const R = rep as unknown as Repertoire, DAY = 864e5, T0 = Date.UTC(2026, 11, 1);
const all: CourseLine[] = R.blocs.flatMap(b => b.systemes.flatMap(s => courseLines(s.id)));
/** Les coups d'une ligne du cours, comme une partie les jouerait. */
const sansOf = (l: CourseLine) => l.path.flatMap((c, i) => (l.opp[i] ? [l.opp[i]!.san, c.san] : [c.san]));
const long = (side: 'w' | 'b') => all.filter(l => l.side === side && l.path.length >= 5).sort((a, b) => b.path.length - a.path.length)[0];
const game = (l: CourseLine, sans: string[], cls?: string[], day = 0, id = 'g' + day) => ({ id, sans, color: l.side, t: (T0 + day * DAY) / 1000, opp: 'adversaire', cls });
const known = (last: number, ivl = 3): PosState => ({ reps: 2, ivl, ease: 2.3, lapses: 0, last, due: last + ivl * DAY, done: true });
const meet = (ok: boolean, t: number): Meet => ({ id: 'x', sys: 'S', ok, t, game: 'g', opp: '', ply: 6, san: 'Nf3', want: 'Nc3' });

describe('tes parties révisent tes lignes', () => {
  it('une partie qui suit une ligne du cours crédite chaque position de la ligne, avec les Blancs comme avec les Noirs', () => {
    for (const side of ['w', 'b'] as const) { const l = long(side), m = meetings([game(l, sansOf(l))]);
      for (const c of l.path) { const e = m.get(c.id); expect(e, `${l.id} ${c.san}`).toHaveLength(1); expect(e![0].ok).toBe(true); expect(e![0].san).toBe(c.san); }
      expect(m.size).toBe(l.path.length); }
  });
  it('toutes les lignes du cours : la partie qui les joue retrouve exactement leurs positions, sans rejouer un coup', () => {
    for (const l of all) { const m = meetings([game(l, sansOf(l))]); expect([...m.keys()], l.id).toEqual(l.path.map(c => c.id)); expect([...m.values()].every(e => e.length === 1 && e[0].ok), l.id).toBe(true); }
  });
  it('un coup que la fiche tolère n\'est jamais une erreur, même si l\'analyse de la partie le note moins bien', () => {
    const hit = all.flatMap(l => l.path.map((c, k) => ({ l, c, k }))).find(x => x.c.ok.length && x.k > 0)!; expect(hit).toBeTruthy();
    const sans = sansOf(hit.l), ply = sans.indexOf(hit.c.san, hit.k), u = hit.c.ok[0], alt = new Chess(hit.c.fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san;
    const played = [...sans.slice(0, ply), alt], m = meetings([game(hit.l, played, played.map((_, i) => (i === ply ? 'inacc' : 'best')))]);
    expect(m.has(hit.c.id)).toBe(false); expect(m.get(hit.l.path[0].id)![0].ok).toBe(true);
  });
  it('un autre coup que celui du cours ne compte contre toi que si l\'analyse le juge moins bon', () => {
    const l = long('w'), sans = sansOf(l), k = l.path.length - 1, ply = sans.length - 1, c = l.path[k];
    const g = new Chess(c.fen), other = g.moves({ verbose: true }).find(x => x.from + x.to + (x.promotion ?? '') !== c.uci && !c.ok.includes(x.from + x.to + (x.promotion ?? '')))!;
    const bad = [...sans.slice(0, ply), other.san], cls = (k: string) => bad.map((_, i) => (i === ply ? k : 'best'));
    expect(meetings([game(l, bad, cls('mistake'))]).get(c.id)![0]).toMatchObject({ ok: false, san: other.san, ply });
    expect(meetings([game(l, bad, cls('inacc'))]).get(c.id)![0].ok).toBe(false);
    expect(meetings([game(l, bad, cls('good'))]).has(c.id)).toBe(false);   // aussi bon que le cours : ni pour ni contre
    expect(meetings([game(l, bad)]).has(c.id)).toBe(false);                // pas encore analysée : on attend
    expect(meetings([game(l, bad, cls('mistake'))]).get(l.path[0].id)![0].ok).toBe(true);   // les coups d'avant restent crédités
  });
  it('la partie n\'est plus suivie une fois sortie du cours', () => {
    const l = long('b'), sans = sansOf(l), m = meetings([game(l, [...sans.slice(0, 2), 'a6', 'a3', 'h6', 'h3'])]);
    expect(m.get(l.path[0].id)).toHaveLength(1); expect(m.size).toBe(1);
  });
  it('les rencontres d\'une position sont rangées de la plus ancienne à la plus récente', () => {
    const l = long('w'), s = sansOf(l), m = meetings([game(l, s, undefined, 5), game(l, s, undefined, 1), game(l, s, undefined, 3)]);
    expect(m.get(l.path[0].id)!.map(e => e.t)).toEqual([1, 3, 5].map(d => T0 + d * DAY));
  });
});

describe('l\'état d\'une position, tes parties comptées', () => {
  it('une position jamais apprise le reste', () => {
    expect(withGames(undefined, [meet(true, T0)])).toBeUndefined();
    const fresh: PosState = { reps: 0 }; expect(withGames(fresh, [meet(true, T0)])).toBe(fresh);
  });
  it('une position à revoir, bien jouée en partie, est de nouveau sue et son intervalle grandit', () => {
    const s = known(T0, 3), at = T0 + 10 * DAY; expect(cardStatus(s, at)).toBe('due');
    const r = withGames(s, [meet(true, at)])!; expect(cardStatus(r, at)).toBe('known'); expect(r.ivl).toBeGreaterThan(3); expect(r.last).toBe(at);
  });
  it('dix parties le même soir valent une révision, pas dix', () => {
    const s = known(T0, 3), at = T0 + 10 * DAY, one = withGames(s, [meet(true, at)])!;
    const ten = withGames(s, Array.from({ length: 10 }, (_, i) => meet(true, at + i * 600e3)))!;
    expect(ten.ivl).toBe(one.ivl); expect(ten.reps).toBe(one.reps);
  });
  it('un mauvais coup en partie fait revenir la position, et slipOf la signale', () => {
    const s = known(T0, 30), at = T0 + 2 * DAY, evs = [meet(true, T0 + DAY), meet(false, at)], r = withGames(s, evs)!;
    expect(cardStatus(r, at + 60e3)).toBe('due'); expect(r.lapses).toBe(1); expect(slipOf(s, evs)?.t).toBe(at);
  });
  it('rejouée dans l\'app après la partie, la position suit l\'app : les parties d\'avant ne comptent plus', () => {
    const at = T0 + 2 * DAY, s = known(at + DAY, 3), evs = [meet(false, at)];
    expect(withGames(s, evs)).toBe(s); expect(slipOf(s, evs)).toBeNull();
  });
  it('une erreur puis le bon coup dans une partie suivante : la position est de nouveau sue', () => {
    const s = known(T0, 30), evs = [meet(false, T0 + 2 * DAY), meet(true, T0 + 4 * DAY)], r = withGames(s, evs)!;
    expect(cardStatus(r, T0 + 5 * DAY)).toBe('known'); expect(slipOf(s, evs)).toBeNull();
  });
});
