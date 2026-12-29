import repData from '../src/data/repertoire.json';
import lignes from '../src/data/lignes.json';
import trunkData from '../src/data/trunk.json';
import { winPct } from '../src/core/winpct';
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import rep from '../src/data/repertoire.json';
import { variantsOf, openingLines, statusOfLine, linesToReview, playable, stateById, courseLines, tree, cardById, kidsOf, pathTo, edgesOf, linesOf, shouldReschedule, trunk, trunkOf, trunkOk, TRUNK_MIN, cardState, cardStatus, reviewCard, betterShare, evalAt, slipBetween, valuesOf } from '../src/core/trunk';
import type { PosState } from '../src/core/types';
import type { Repertoire } from '../src/core/types';

const R = rep as unknown as Repertoire;
const lines = new Map(R.blocs.flatMap(b => b.systemes.flatMap(s => s.branches.map(br => [br.id, { br, sys: s.id, side: b.side }] as const))));
const move = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

const LV = lignes as { n: number; ev: number[] }, TD = trunkData as unknown as { lines: { id: string; ids: string[]; x?: 1 }[] };
describe('le tronc', () => {
  const all = trunk(0), T = trunk();
  it('une fiche par position, de la plus fréquente à la plus rare', () => {
    expect(T.length).toBeGreaterThan(150); expect(T.length).toBeLessThan(300);
    expect(new Set(all.map(c => c.id)).size).toBe(all.length);
    expect(T.every(c => c.p >= TRUNK_MIN)).toBe(true);
    expect(T.map(c => c.p)).toEqual([...T.map(c => c.p)].sort((a, b) => b - a));
  });
  it('chaque fiche : c\'est à toi de jouer, ton coup est légal et c\'est celui du cours', () => {
    for (const c of all) {
      expect(new Chess(c.fen).turn(), c.id).toBe(c.side);
      expect(move(c.fen, c.uci).san, c.id).toBe(c.san);
      const l = lines.get(c.line); expect(l, c.line).toBeTruthy(); expect(l!.side).toBe(c.side);
      expect(l!.br.moves[c.k].uci, `${c.line}:${c.k}`).toBe(c.uci);
      expect(lines.has(c.line) && [...lines.values()].some(x => x.sys === c.sys), c.sys).toBe(true);
    }
  });
  it('chaque fiche a une idée courte, et ses coups tolérés et ses réponses adverses sont légaux', () => {
    for (const c of all) {
      expect(c.idea.length, c.id).toBeGreaterThan(5); expect(c.idea, c.id).toMatch(/^([A-ZÉÀÇ…]|[a-h](x[a-h])?[1-8])/); expect(c.idea.length, c.idea).toBeLessThanOrEqual(150);
      for (const u of c.ok) { expect(() => move(c.fen, u), c.id).not.toThrow(); expect(u).not.toBe(c.uci); }
      const after = new Chess(c.fen); after.move({ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4) });
      for (const r of c.reps) { expect(move(after.fen(), r.uci).san, c.id).toBe(r.san); expect(r.p).toBeGreaterThanOrEqual(8); }
    }
  });
  it('un coup du cours ou un coup qui le vaut compte comme bon', () => {
    const c = T.find(x => x.ok.length)!; expect(trunkOk(c, c.uci)).toBe(true); expect(trunkOk(c, c.ok[0])).toBe(true); expect(trunkOk(c, 'a1a1')).toBe(false);
  });
  it('les fiches d\'un cours sont rangées dedans', () => { const s = T[5].sys; expect(trunkOf(s).length).toBeGreaterThan(0); expect(trunkOf(s).every(c => c.sys === s)).toBe(true); });
});


describe('l\'arbre : les lignes depuis le coup 1', () => {
  const T = tree(), key = (f: string) => f.split(' ').slice(0, 4).join(' ');
  /** Rejoue un chemin depuis la position de départ et rend la position avant le dernier coup à toi. */
  const replay = (path: ReturnType<typeof pathTo>) => { const g = new Chess(); path.forEach((c, i) => { if (c.via) g.move({ from: c.via.uci.slice(0, 2), to: c.via.uci.slice(2, 4), promotion: c.via.uci[4] }); expect(key(g.fen()), c.id).toBe(key(c.fen)); if (i < path.length - 1) g.move({ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), promotion: c.uci[4] }); }); return g; };
  it('contient tout le tronc, et quelques suites prolongées', () => {
    expect(trunk().every(c => cardById(c.id))).toBe(true);
    const ext = T.filter(c => c.ext); expect(ext.length).toBeGreaterThan(20); expect(ext.every(c => c.p < TRUNK_MIN)).toBe(true);
  });
  it('chaque fiche se rejoue depuis le coup 1 : les coups adverses et les tiens s\'enchaînent jusqu\'à sa position', () => {
    for (const c of T) { const path = pathTo(c); expect(path[0].par).toBeUndefined(); expect(path[0].side === 'w' ? !path[0].via : !!path[0].via, c.id).toBe(true); replay(path); }
  });
  it('les coups adverses : une part des parties plausible, et les transpositions arrivent bien à la position annoncée', () => {
    for (const c of T) {
      if (c.via) { expect(c.via.f, c.id).toBeGreaterThan(0); expect(c.via.f).toBeLessThanOrEqual(100); if (c.via.q) expect(c.via.alt, c.id).toBeTruthy(); }
      for (const e of edgesOf(c)) { const g = new Chess(c.fen); g.move({ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), promotion: c.uci[4] }); expect(g.move({ from: e.uci.slice(0, 2), to: e.uci.slice(2, 4), promotion: e.uci[4] }).san, c.id).toBe(e.san); expect(key(g.fen()), c.id).toBe(key(e.to.fen)); }
    }
  });
  it('les lignes couvrent toutes les fiches, et celles d\'une ouverture finissent dans cette ouverture', () => {
    const all = linesOf(), seenIds = new Set(all.flatMap(l => l.map(c => c.id))); expect(seenIds.size).toBe(T.length);
    expect(all.length).toBeGreaterThan(60); expect(all.every(l => !kidsOf(l[l.length - 1]).length)).toBe(true);
    const sys = T.find(c => c.p > 0.03 && c.par)!.sys, mine = linesOf([sys]); expect(mine.length).toBeGreaterThan(0); expect(mine.every(l => l[l.length - 1].sys === sys)).toBe(true);
    expect(new Set(mine.flatMap(l => l.map(c => c.id)))).toEqual(new Set([...new Set(mine.flatMap(l => l.map(c => c.id)))].filter(id => cardById(id))));
    for (const c of T.filter(x => x.sys === sys)) expect(mine.some(l => l.includes(c)), c.id).toBe(true);
  });
  it('une position sue rejouée en passant ne change pas de date ; une faute, si', () => {
    const now = Date.now(), known = reviewCard(undefined, true, now);
    expect(shouldReschedule(known, true, now)).toBe(false); expect(shouldReschedule(known, false, now)).toBe(true);
    expect(shouldReschedule(undefined, true, now)).toBe(true); expect(shouldReschedule(reviewCard(undefined, true, now - 10 * 86400000), true, now)).toBe(true);
  });
});


describe('une ouverture = une liste de lignes', () => {
  const allSys = R.blocs.flatMap(b => b.systemes.map(s => s.id));
  it('l\'index calculé à la construction dit la même chose que le cours rejoué', () => {
    for (const sys of allSys) for (const l of openingLines([sys])) { const p = playable(l); expect(p, l.key).toBeTruthy(); expect(p!.path.map(c => c.id), l.key).toEqual(l.ids); expect(p!.opp.length).toBe(l.ids.length); }
  });
  it('les variantes : nommées, sans doublon de ligne, de la plus jouée à la plus rare, « Autres lignes » en dernier', () => {
    const sys = tree().find(c => c.p > 0.03 && c.par)!.sys, V = variantsOf([sys]), L = openingLines([sys]);
    expect(V.length).toBeGreaterThan(1); expect(V.every(v => v.name && v.lines.length)).toBe(true); expect(L.length).toBe(V.reduce((a, v) => a + v.lines.length, 0));
    expect(new Set(L.map(l => l.key)).size).toBe(L.length); expect(new Set(L.map(l => l.ids.join(' '))).size).toBe(L.length);
    // l'ordre suit la part des parties qui passent par la variante (là où elle quitte les autres), pas la rareté de sa dernière position
    const named = V.filter(v => v.name !== 'Autres lignes'), top = named.map(v => v.f ?? 0); expect(top).toEqual([...top].sort((a, b) => b - a));
    expect(top[0]).toBeGreaterThan(0); expect(top.every(f => f <= 1)).toBe(true);
    if (V.some(v => v.name === 'Autres lignes')) expect(V[V.length - 1].name).toBe('Autres lignes');
    // la Sveshnikov : la grande idée (9.Nd5) passe avant les coups de côté du 6e coup
    const sv = variantsOf(['B2', 'B8', 'B9', 'Bn2']), at = (id: string) => sv.findIndex(v => v.lines.some(l => l.line === id));
    expect(at('B2a')).toBe(0); expect(at('B2b')).toBeLessThan(at('B2n')); expect(at('B2n')).toBeGreaterThan(0);
    // toutes les lignes du cours sont dans une variante, à un doublon de chemin près
    const all = R.blocs.flatMap(b => b.systemes.map(s => s.id)).flatMap(id => openingLines([id])); expect(all.length).toBeGreaterThan(350);
  });
  it('chaque ligne se rejoue coup par coup : le coup adverse, puis le tien, jusqu\'au bout', () => {
    const key = (f: string) => f.split(' ').slice(0, 4).join(' ');
    for (const sys of allSys) for (const l of courseLines(sys)) { const g = new Chess();
      l.path.forEach((c, i) => { const o = l.opp[i]; if (o) g.move({ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), promotion: o.uci[4] });
        expect(key(g.fen()), `${l.id}:${i}`).toBe(key(c.fen)); g.move({ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), promotion: c.uci[4] }); }); }
  });
  it('une ligne : nouvelle tant qu\'une position n\'a jamais été jouée, puis apprise, puis à revoir quand une position est due', () => {
    const L = openingLines([allSys[0]]), now = Date.now(), ok = reviewCard(undefined, true, now), old = reviewCard(undefined, true, now - 30 * 86400000);
    expect(ok.reps).toBe(1); expect(ok.due).toBeGreaterThan(now); expect(reviewCard(ok, false, now).lapses).toBe(1);
    expect(statusOfLine(L[0].ids, () => undefined, now)).toBe('new'); expect(statusOfLine(L[0].ids, () => ok, now)).toBe('done');
    const shared = L[0].ids[0]; expect(statusOfLine(L[0].ids, id => (id === shared ? old : ok), now)).toBe('due');
    // réviser : seulement des lignes apprises, et une position due partagée par plusieurs lignes ne compte qu'une fois
    expect(linesToReview(L, () => undefined, now)).toEqual([]); expect(linesToReview(L, () => ok, now)).toEqual([]);
    expect(linesToReview(L, id => (id === shared ? old : ok), now).length).toBe(1);
  });
  it('une position hors de l\'arbre hérite de la ligne du cours déjà apprise', () => {
    const l = openingLines(allSys.slice(0, 3)).find(x => x.d < x.ids.length)!, deepId = l.ids[l.d], now = Date.now();
    expect(stateById(deepId, undefined, {})).toBeUndefined();
    const owner = [...R.blocs.flatMap(b => b.systemes.flatMap(s => s.branches.map(x => x.id)))].find(id => stateById(deepId, undefined, { [id]: { clean: 1, last: now, due: now + 86400000 } as never }));
    expect(owner).toBeTruthy(); expect(stateById(deepId, { [deepId]: reviewCard(undefined, false, now) }, {})!.lapses).toBe(1);
  });
});

describe('la progression survit au rangement du cours', () => {
  it('chaque position garde la ligne qui lui prête sa progression (scripts/trunk/owner.json)', async () => {
    const own = (await import('../scripts/trunk/owner.json')).default as Record<string, string>;
    for (const c of tree()) if (own[c.id]) expect(c.line, c.san).toBe(own[c.id]);
  });
});

describe('ce que vaut une ligne', () => {
  const fams = [['B2', 'B8', 'B9'], ['C1'], ['C5'], ['D2'], ['B13']];
  it('chaque ligne a un rôle et un résultat, et une idée n\'a qu\'une ligne principale, placée en tête', () => {
    for (const f of fams) { const v = valuesOf(f);
      for (const x of variantsOf(f)) { const r = x.lines.map(l => v.get(l.line)!.role); expect(r.filter(y => y === 'main').length).toBeLessThanOrEqual(1); if (r.includes('main')) expect(r[0]).toBe('main'); } }
  });
  it('l\'évaluation est à jour : une paire par position, dans l\'ordre de trunk.json', () => {
    const ids = new Set(TD.lines.flatMap(l => l.ids)); expect(LV.n).toBe(ids.size); expect(LV.ev.length).toBe(2 * ids.size); expect(LV.ev.every(x => typeof x === 'number')).toBe(true);
    // 1.d4 vaut à peu près l'égalité ; la dame prise dans l'Accepté (5…Bxf3) est gagnante
    expect(Math.abs(evalAt(TD.lines.find(l => l.id === 'C1x1')!.ids[0], 1)!)).toBeLessThan(60);
  });
  it('les fautes adverses suivent les seuils de l\'analyse : ?! ? ??', () => {
    const l = TD.lines.find(x => x.id === 'C5a3')!, s = l.ids.map((id, i) => (i ? slipBetween(l.ids[i - 1], id)?.k : undefined)).filter(Boolean);
    expect(s).toContain('blunder'); expect(slipBetween(undefined, l.ids[0])).toBeUndefined();
  });
  it('aucun coup du cours ne coûte cher tant que tu n\'es pas gagnant', () => {
    const w = (c: number) => winPct(c, null), bad = TD.lines.filter(l => !l.x).flatMap(l => l.ids.filter(id => { const a = evalAt(id, 0)!, b = evalAt(id, 1)!; return b < 130 && w(a) - w(b) >= 9; }).map(id => l.id));
    expect(bad).toEqual([]);
  });
  it('la fin d\'une ligne : un pourquoi, un plan, et des coups que ses pièces peuvent jouer', () => {
    let n = 0; for (const b of (repData as unknown as { blocs: { side: string; systemes: { branches: { id: string; moves: { san: string }[]; fin?: { pourquoi: string; plan: string; coups: string[] } }[] }[] }[] }).blocs) for (const s of b.systemes) for (const x of s.branches) { if (!x.fin) continue; n++;
      expect(x.fin.pourquoi.length, x.id).toBeLessThanOrEqual(115); expect(x.fin.plan.length, x.id).toBeLessThanOrEqual(120); expect(x.fin.coups.length, x.id).toBeLessThanOrEqual(3);
      const g = new Chess(); for (const m of x.moves) g.move(m.san); if (x.fin.coups[0]) expect(g.get(x.fin.coups[0].slice(0, 2) as never)?.color, x.id).toBe(b.side); }
    expect(n).toBeGreaterThanOrEqual(137);
  });
  it('une réfutation finit nettement mieux', () => {
    for (const f of fams) for (const x of valuesOf(f).values()) if (x.role === 'punish') expect(['win', 'plus']).toContain(x.gain);
    for (const f of fams) { const s = betterShare(f); expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(1); }
  });
});
