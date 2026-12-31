import { describe, expect, it } from 'vitest';
import { chanceAt, inReach, isQuestion, loopSet, mixCalm, onAxis, posKey } from '../src/core/loop';
import type { Fault } from '../src/core/analysis';
import { Chess, tryMove, uciOf } from '../src/core/chess';
import CALMES from '../src/data/calmes.json';
const NOW = Date.parse('2026-12-23');
const f = (id: string, o: Partial<Fault> = {}, wb = 60): Fault => ({ id, game: 'g' + id, fen: '', side: 'w', ply: 40, theme: 'Tactique ratée', phase: 'milieu de partie', mat: 0, opp: '', date: '2026.12.20', result: 'L', move_no: 21, opening: '',
  best: { san: 'Rg1', uci: 'h1g1', score: '', desc: '', suite: '', reply: null }, played: { san: 'Qe5+', uci: 'd4e5', score: '', wp_before: wb, wp_after: 30, refut: '' }, ...o });
describe('à ta portée', () => {
  it('lit la chance entre deux niveaux', () => { expect(chanceAt([10, 20, 30, 40, 50], 2000)).toBe(15); expect(chanceAt([10, 20, 30, 40, 50], 1500)).toBe(10); expect(chanceAt([10, 20, 30, 40, 50], 3000)).toBe(50); });
  it('garde ce que ton niveau trouve et ton prochain palier, écarte le trop dur', () => {
    expect(inReach([55, 55, 55, 55, 55], 1900)).toBe(true); expect(inReach([10, 16, 24, 30, 36], 1900)).toBe(true); expect(inReach([5, 6, 7, 8, 9], 1900)).toBe(false); expect(inReach([20, 21, 22, 23, 24], 1900)).toBe(false); });
  it('ce qui est trop dur aujourd\'hui revient quand tu montes', () => { const p = [2, 5, 9, 18, 30]; expect(inReach(p, 1900)).toBe(false); expect(inReach(p, 2300)).toBe(true); });
  it('sans mesure, rien n\'est caché', () => { expect(inReach(undefined, 1900)).toBe(true); });
  it('cinq bons coups ou plus : pas une question', () => { expect(isQuestion(f('a', { good: ['a', 'b', 'c', 'd', 'e'] }))).toBe(false); expect(isQuestion(f('a'))).toBe(true); });
});
const clear = () => true;
describe('la séance', () => {
  it('ne pose pas ce qu\'elle ne sait pas expliquer', () => { expect(loopSet([f('a'), f('b')], {}, { elo: 1900, clear: x => x.id === 'b' }, 5, NOW).map(p => p.f.id)).toEqual(['b']); });
  it('écarte le trop dur et ce qui attend sa date', () => {
    const st = { b: { reps: 1, due: NOW + 864e5 } }, L = [f('a'), f('b'), f('c', { lv: [1, 1, 1, 1, 1] })]; expect(loopSet(L, st, { elo: 1900, clear }, 5, NOW).map(p => p.f.id)).toEqual(['a']); });
  it('mélange : deux ouvertures alternent', () => { const L = ['s1', 's2', 's3', 'a1', 'a2'].map(id => f(id, { ply: 16 })); expect(loopSet(L, {}, { elo: 1900, clear, group: x => x.id[0] }, 4, NOW).map(p => p.f.id[0]).sort()).toEqual(['a', 'a', 's', 's']); });
  it('une idée ratée revient dans une autre partie', () => {
    const st = { vu: { reps: 1, lapses: 1, ivl: 1, last: NOW - 36e5, due: NOW + 8e7 } }, L = [f('vu', { theme: 'Mat raté' }), ...['x', 'y', 'z'].map(id => f(id, { theme: 'Pion perdu' }, 65)), f('kin', { theme: 'Mat raté' })];
    expect(loopSet(L, st, { elo: 1900, clear }, 1, NOW)[0].f.id).toBe('kin'); });
  it('alterne : à toi, à lui', () => { const calm = { fen: 'r4rk1/1b2bppp/pp2p3/2q3B1/4PPn1/P1NB4/1PQ3PP/3R1R1K w - - 0 19', theme: 'Menace ignorée', played: { san: 'h3', uci: 'h2h3', score: '', wp_before: 65, wp_after: 23, refut: '19...Ne3 20.Bxe7 Qxe7' } };
    const L = [...['a', 'b', 'c'].map(id => f(id, {}, 90)), f('l1', calm), f('l2', calm)]; expect(loopSet(L, {}, { elo: 1900, clear }, 5, NOW).map(p => p.k)).toEqual(['toi', 'lui', 'toi', 'lui', 'toi']); expect(loopSet(L, {}, { elo: 1900, clear, mine: true }, 5, NOW).every(p => p.k === 'toi')).toBe(true); });
  it('chaque axe a ses positions', () => { expect(onAxis(f('a', { ply: 10 }), 'ouverture')).toBe(true); expect(onAxis(f('a', {}, 80), 'conclure')).toBe(true); expect(onAxis(f('a', {}, 30), 'defendre')).toBe(true); expect(onAxis(f('a', {}, 30), 'conclure')).toBe(false); expect(onAxis(f('a'), 'punir')).toBe(true); });
  it('une faute d\'ouverture garde sa propre date', () => { expect(posKey({ f: f('a', { ply: 10 }), k: 'toi' })).toBe('ouv:a'); expect(posKey({ f: f('a'), k: 'toi' })).toBe('a'); expect(posKey({ f: f('a'), k: 'lui' })).toBe('calme:a'); });
});
describe('les positions tranquilles', () => {
  const S = ['a', 'b', 'c', 'd', 'e'].map(id => ({ f: f(id), k: 'toi' as const })), C = Array.from({ length: 6 }, (_, i) => f('t' + i));
  it('deux sur cinq, jamais annoncées, et elles changent de place', () => { const R = [0, 1, 2, 3, 4].map(n => mixCalm(S, C, n)); for (const r of R) { expect(r).toHaveLength(5); expect(r.filter(p => p.k === 'calme')).toHaveLength(2); }
    expect(new Set(R.map(r => r.map(p => (p.k === 'calme' ? 1 : 0)).join(''))).size).toBe(5); expect(R[0].find(p => p.k === 'calme')!.f.id).not.toBe(R[1].find(p => p.k === 'calme')!.f.id); });
  it('trop peu d\'erreurs : on ne mélange pas', () => { expect(mixCalm(S.slice(0, 2), C, 0)).toHaveLength(2); });
  it('chaque position se joue, et les coups acceptés sont légaux', () => { for (const c of CALMES) { const g = new Chess(c.avant); expect(tryMove(g, c.il), c.g).toBeTruthy(); expect(g.fen().split(' ')[0]).toBe(c.fen.split(' ')[0]); const L = new Chess(c.fen).moves({ verbose: true }).map(uciOf); for (const u of c.ok) expect(L).toContain(u); expect(c.ok).toContain(uciOf(tryMove(new Chess(c.fen), c.moi)!)); expect(c.ok.length).toBeGreaterThanOrEqual(6); } });
});
