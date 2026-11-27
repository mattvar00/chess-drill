import { describe, it, expect } from 'vitest';
import { MAIA_ELOS, likelyElo, packP, skillGames, skillProfile } from '../src/core/skill';
import type { Game } from '../src/core/types';

const K = MAIA_ELOS.length;
/** Vraisemblance en cloche autour d'un niveau, puis écriture compacte comme l'analyse de nuit. */
const around = (elo: number) => MAIA_ELOS.map(e => packP(Math.exp(-1 - ((e - elo) / 900) ** 2)));
/** Une partie de 60 demi-coups : mes coups ressemblent à `me`, ceux de l'adversaire à `op`. Milieu de jeu au 20e demi-coup, finale au 44e. */
function game(id: number, me: number, op: number, color: 'w' | 'b' = 'w', bookDepth = 0): Game {
  const sans = new Array(60).fill('e4'), mp: number[] = [], wp: number[] = [];
  for (let i = 0; i < 60; i++) { const mine = (i % 2 === 0) === (color === 'w'); mp.push(...around(mine ? me : op)); wp.push(50); } wp.push(50);
  return { id: 'g' + id, t: id, color, sans, mp, wp, st: { acc: 80, loss: 0, blunder: 0, mistake: 0, inacc: 0, depth: 16, ph: [20, 44] },
    a: bookDepth ? { status: 'out', depth: bookDepth, branches: ['B1'] } : { status: 'nobook', depth: 0 } } as unknown as Game;
}
const BR = { B1: { br: {}, sys: {}, bloc: { id: 'b', titre: 'Contre 1.e4', side: 'b' } } } as never;

describe('profil face aux adversaires', () => {
  it('écrit une probabilité sur deux chiffres', () => { expect(packP(1)).toBe(0); expect(packP(Math.exp(-1.24))).toBe(12); expect(packP(0)).toBe(99); });
  it('retrouve le niveau le plus vraisemblable', () => {
    for (const e of [1400, 1900, 2250]) expect(Math.abs(likelyElo(around(e).map(v => -v / 10)) - e)).toBeLessThan(60);
    expect(likelyElo([-3, -2.5, -2, -1.5, -1])).toBe(3100); expect(likelyElo([-1, -1.5, -2, -2.5, -3])).toBe(700);
  });
  it('donne un écart positif et fiable quand tu joues comme un joueur mieux classé', () => {
    const rows = skillProfile(Array.from({ length: 40 }, (_, i) => game(i, 2100, 1700)), BR, 100);
    const mid = rows.find(r => r.id === 'ph:milieu')!; expect(mid.gap).toBeGreaterThan(300); expect(mid.sure).toBe(true); expect(mid.lo).toBeGreaterThan(0);
    expect(rows.find(r => r.id === 'ph:finale')!.gap).toBeGreaterThan(300); expect(rows.find(r => r.id === 'ph:cours')).toBeUndefined();
  });
  it("ne dit rien de fiable quand il n'y a pas d'écart", () => {
    const rows = skillProfile(Array.from({ length: 40 }, (_, i) => game(i, 1900, 1900)), BR, 100);
    for (const r of rows) { expect(Math.abs(r.gap)).toBeLessThan(5); expect(r.sure).toBe(false); }
  });
  it('sépare les coups du cours, et range le reste par famille d’ouverture', () => {
    const rows = skillProfile(Array.from({ length: 40 }, (_, i) => game(i, 1800, 1900, 'b', 12)), BR, 100);
    expect(rows.find(r => r.id === 'ph:cours')!.n).toBe(40 * 6); expect(rows.find(r => r.id === 'ph:hors')!.n).toBe(40 * 4);
    const fam = rows.find(r => r.id === 'fam:b')!; expect(fam.label).toBe('Avec les Noirs contre 1.e4'); expect(fam.n).toBe(40 * 20); expect(fam.gap).toBeLessThan(0);
    expect(rows.find(r => r.id === 'sit:egal')!.n).toBe(40 * 20);
  });
  it('compte les gaffes des deux camps', () => {
    const g = game(1, 1900, 1900); for (const [i, w] of [[20, 40], [22, 30], [24, 20]]) for (let j = i + 1; j < g.wp!.length; j++) g.wp![j] = w;   // trois de mes douze coups du milieu de jeu perdent 10 points
    const mid = skillProfile(Array.from({ length: 30 }, () => g), BR, 100).find(r => r.id === 'ph:milieu')!;
    expect(mid.bigMe).toBe(25); expect(mid.bigOp).toBe(0);
  });
  it('ignore les parties sans passe Maia, et se tait sans assez de coups', () => {
    const bare = { ...game(1, 2000, 1800), mp: undefined } as Game;
    expect(skillGames([bare, game(2, 2000, 1800)])).toBe(1); expect(skillProfile([bare], BR)).toEqual([]); expect(skillProfile([game(2, 2000, 1800)], BR)).toEqual([]);
  });
  it('rend le même résultat à chaque calcul', () => { const G = Array.from({ length: 25 }, (_, i) => game(i, 1900 + (i % 5) * 60, 1900)); expect(skillProfile(G, BR, 100)).toEqual(skillProfile(G, BR, 100)); });
});
