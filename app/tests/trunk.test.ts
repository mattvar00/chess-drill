import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import rep from '../src/data/repertoire.json';
import { variantsOf, openingLines, statusOfLine, nextToLearn, linesToReview, playable, stateById, courseLines, deepLines, deepLearn, deepDue, lineStatus, anyCard, tree, cardById, kidsOf, pathTo, edgesOf, linesOf, learnLines, reviewTargets, freeTargets, drawReply, shouldReschedule, trunk, trunkOf, trunkOk, TRUNK_MIN, cardState, cardKnown, cardStatus, sessionQueue, reviewCard, trunkCount, SESSION_SIZE, SESSION_NEW } from '../src/core/trunk';
import type { PosState } from '../src/core/types';
import type { Repertoire } from '../src/core/types';

const R = rep as unknown as Repertoire;
const lines = new Map(R.blocs.flatMap(b => b.systemes.flatMap(s => s.branches.map(br => [br.id, { br, sys: s.id, side: b.side }] as const))));
const move = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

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
      expect(c.idea.length, c.id).toBeGreaterThan(5); expect(c.idea[0], c.idea).toBe(c.idea[0].toUpperCase());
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

describe('la séance', () => {
  const T = trunk(), now = 1_800_000_000_000, DAY = 86400000;
  it('sans rien savoir : les positions les plus fréquentes, pas plus que la taille d\'une séance', () => {
    const q = sessionQueue(T, () => undefined, now);
    expect(q.length).toBe(SESSION_SIZE); expect(q.map(c => c.id)).toEqual(T.slice(0, SESSION_SIZE).map(c => c.id));
  });
  it('les positions à revoir passent avant les nouvelles, et il reste de la place pour du nouveau', () => {
    const st = new Map<string, PosState>(T.slice(20, 40).map(c => [c.id, { reps: 2, ivl: 3, due: now - DAY, last: now - 4 * DAY }]));
    const q = sessionQueue(T, c => st.get(c.id), now);
    expect(q.length).toBe(SESSION_SIZE); expect(q.filter(c => st.has(c.id)).length).toBe(SESSION_SIZE - SESSION_NEW); expect(st.has(q[0].id)).toBe(true);
  });
  it('une position ratée repasse avant une position plus fréquente réussie', () => {
    const a = T[30], b = T[10]; const st = new Map<string, PosState>([[a.id, { reps: 3, ivl: 1, lapses: 8, due: now - 1 }], [b.id, { reps: 3, ivl: 3, lapses: 0, due: now - 1 }]]);
    const q = sessionQueue([a, b], c => st.get(c.id), now); expect(q[0].id).toBe(a.p * 9 > b.p ? a.id : b.id);
  });
  it('quand tout est su et rien n\'est dû, la séance est vide', () => {
    expect(sessionQueue(T, () => ({ reps: 1, ivl: 5, due: now + DAY }), now)).toEqual([]);
  });
  it('réussie : sue et revue dans trois jours ; ratée : à revoir demain', () => {
    const ok = reviewCard(undefined, true, now); expect(cardKnown(ok)).toBe(true); expect(ok.due).toBe(now + 3 * DAY); expect(cardStatus(ok, now)).toBe('known');
    const ko = reviewCard(ok, false, now); expect(cardKnown(ko)).toBe(false); expect(ko.due).toBe(now + DAY); expect(cardStatus(ko, now + 2 * DAY)).toBe('due');
    expect(cardStatus(undefined, now)).toBe('new');
  });
  it('une variante du cours déjà réussie valide ses positions, tant que la fiche n\'a pas été jouée', () => {
    const c = T[3], line = { clean: 2, runs: 3, last: now - DAY, due: now + 5 * DAY, ivl: 6, ease: 2.4, fails: 0 };
    const s = cardState(c, {}, { [c.line]: line }); expect(cardKnown(s)).toBe(true); expect(s!.due).toBe(line.due);
    expect(cardState(c, {}, { [c.line]: { ...line, clean: 0 } })).toBeUndefined();
    const own = { reps: 4, ivl: 1, due: now }; expect(cardState(c, { [c.id]: own }, { [c.line]: line })).toBe(own);
  });
  it('le compte : sues, à revoir, nouvelles', () => {
    const st = new Map<string, PosState>([[T[0].id, { reps: 1, ivl: 3, due: now + 2 * DAY }], [T[1].id, { reps: 1, ivl: 1, due: now - 1 }], [T[2].id, { reps: 2, ivl: 3, due: now + DAY / 2 }]]);
    const n = trunkCount(T, c => st.get(c.id), now); expect(n).toEqual({ total: T.length, known: 2, due: 1, fresh: T.length - 3, tomorrow: 1 });
  });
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
  it('apprendre : la ligne de la position nouvelle la plus fréquente d\'abord, puis la même ouverture, sans dépasser le budget', () => {
    const none = () => undefined, first = learnLines(linesOf(), none, 4);
    expect(first.length).toBeGreaterThan(0); expect(first[0][0].p).toBe(Math.max(...T.filter(c => !c.par).map(c => c.p)));
    // tout est su sauf une position rare : c'est sa ligne qui sort
    const rare = T.filter(c => !kidsOf(c).length).sort((a, b) => a.p - b.p)[0], st = (c: ReturnType<typeof tree>[number]) => (c === rare ? undefined : reviewCard(undefined, true));
    const l = learnLines(linesOf(), st, 4); expect(l.length).toBe(1); expect(l[0][l[0].length - 1]).toBe(rare);
    expect(learnLines(linesOf(), () => reviewCard(undefined, true), 4)).toEqual([]);
  });
  it('réviser : une partie par branche à revoir, la plus profonde ; rien si rien n\'est dû', () => {
    const now = Date.now(), old = reviewCard(undefined, true, now - 10 * 86400000), fresh = reviewCard(undefined, true, now);
    const leaf = T.filter(c => !kidsOf(c).length && pathTo(c).length >= 4)[0], path = pathTo(leaf);
    const st = (c: ReturnType<typeof tree>[number]) => (path.includes(c) ? old : fresh);
    expect(reviewTargets(T, st, now)).toEqual([leaf]);
    expect(reviewTargets(T, () => fresh, now)).toEqual([]);
    expect(freeTargets(T, () => fresh, 3, () => 0.5).length).toBe(3);
  });
  it('en partie : le coup adverse est tiré parmi les suites déjà vues ; sinon la partie s\'arrête', () => {
    const c = T.find(x => edgesOf(x).length >= 2)!, es = edgesOf(c), known = reviewCard(undefined, true);
    expect(drawReply(c, () => undefined)).toBeNull();
    expect(drawReply(c, x => (x === es[1].to ? known : undefined))!.to).toBe(es[1].to);
    expect(drawReply(c, () => known, () => 0)!.to).toBe(es[0].to); expect(drawReply(c, () => known, () => 0.999999)!.to).toBe(es[es.length - 1].to);
  });
  it('une position sue rejouée en passant ne change pas de date ; une faute, si', () => {
    const now = Date.now(), known = reviewCard(undefined, true, now);
    expect(shouldReschedule(known, true, now)).toBe(false); expect(shouldReschedule(known, false, now)).toBe(true);
    expect(shouldReschedule(undefined, true, now)).toBe(true); expect(shouldReschedule(reviewCard(undefined, true, now - 10 * 86400000), true, now)).toBe(true);
  });
});

describe('aller plus loin : le reste du cours dans le même entraînement', () => {
  const key = (f: string) => f.split(' ').slice(0, 4).join(' ');
  it('chaque ligne du cours se rejoue fiche par fiche, et partage ses positions avec l\'arbre', () => {
    let deep = 0, shared = 0;
    for (const b of R.blocs) for (const s of b.systemes) for (const l of courseLines(s.id)) {
      const g = new Chess(); expect(l.path.length, l.id).toBeGreaterThan(0); expect(l.side).toBe(b.side);
      l.path.forEach((c, i) => { const o = l.opp[i]; if (o) g.move({ from: o.uci.slice(0, 2), to: o.uci.slice(2, 4), promotion: o.uci[4] });
        expect(key(g.fen()), `${l.id}:${i}`).toBe(key(c.fen)); expect(anyCard(c.id)).toBe(c); if (c.deep) deep++; else { shared++; expect(cardById(c.id)).toBe(c); }
        g.move({ from: c.uci.slice(0, 2), to: c.uci.slice(2, 4), promotion: c.uci[4] }); });
      expect(l.path.slice(0, l.deepFrom).every(c => !c.deep)).toBe(true);
    }
    expect(deep).toBeGreaterThan(1000); expect(shared).toBeGreaterThan(300);
  });
  it('les lignes plus loin d\'une ouverture : uniques, les suites des positions fréquentes d\'abord', () => {
    const sys = tree().find(c => c.p > 0.03 && c.par)!.sys, L = deepLines([sys]);
    expect(L.length).toBeGreaterThan(0); expect(L.every(l => l.deepFrom < l.path.length)).toBe(true);
    expect(new Set(L.map(l => l.path.map(c => c.id).join(' '))).size).toBe(L.length);
    const w = L.map(l => (l.deepFrom ? l.path[l.deepFrom - 1].p : 0)); expect(w).toEqual([...w].sort((a, b) => b - a));
  });
  it('apprendre plus loin : dans l\'ordre, sans dépasser le budget ; réviser : la ligne coupée à la dernière position due', () => {
    const sys = tree().find(c => c.p > 0.03 && c.par)!.sys, L = deepLines([sys]), now = Date.now(), old = reviewCard(undefined, true, now - 10 * 86400000), fresh = reviewCard(undefined, true, now);
    const first = deepLearn(L, () => undefined, 4); expect(first[0]).toBe(L[0]); expect(deepLearn(L, () => fresh, 4)).toEqual([]);
    expect(lineStatus(L[0].path, () => undefined)).toBe('new'); expect(lineStatus(L[0].path, () => fresh, now)).toBe('known'); expect(lineStatus(L[0].path, () => old, now)).toBe('due');
    const target = L[0].path[L[0].deepFrom], due = deepDue(L, c => (c === target ? old : fresh), now);
    expect(due.length).toBe(1); expect(due[0].path[due[0].path.length - 1]).toBe(target); expect(deepDue(L, () => fresh, now)).toEqual([]);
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
    const named = V.filter(v => v.name !== 'Autres lignes'), top = named.map(v => Math.max(...v.lines.map(l => l.end?.p ?? 0))); expect(top).toEqual([...top].sort((a, b) => b - a));
    if (V.some(v => v.name === 'Autres lignes')) expect(V[V.length - 1].name).toBe('Autres lignes');
    for (const v of V) { const w = v.lines.map(l => l.end?.p ?? 0); expect(w).toEqual([...w].sort((a, b) => b - a)); }
    // toutes les lignes du cours sont dans une variante, à un doublon de chemin près
    const all = R.blocs.flatMap(b => b.systemes.map(s => s.id)).flatMap(id => openingLines([id])); expect(all.length).toBeGreaterThan(350);
  });
  it('apprendre : la première ligne pas encore jouée en entier ; réviser : seulement des lignes apprises, sans doublon', () => {
    const sys = tree().find(c => c.p > 0.03 && c.par)!.sys, L = openingLines([sys]), now = Date.now(), ok = reviewCard(undefined, true, now), old = reviewCard(undefined, true, now - 30 * 86400000);
    expect(nextToLearn(L, () => undefined)).toBe(L[0]); expect(nextToLearn(L, () => ok)).toBeUndefined();
    const first = new Set(L[0].ids), st1 = (id: string) => (first.has(id) ? ok : undefined);
    expect(statusOfLine(L[0].ids, st1, now)).toBe('done'); expect(nextToLearn(L, st1)).toBe(L.find(l => l.ids.some(id => !first.has(id))));
    expect(linesToReview(L, st1, now)).toEqual([]);
    const shared = L[0].ids[0]; expect(linesToReview(L, id => (id === shared ? old : ok), now).length).toBe(1);
    expect(statusOfLine(L[0].ids, id => (id === shared ? old : ok), now)).toBe('due');
  });
  it('une position hors de l\'arbre hérite de la ligne du cours déjà apprise', () => {
    const l = openingLines(allSys.slice(0, 3)).find(x => x.d < x.ids.length)!, deepId = l.ids[l.d], now = Date.now();
    expect(stateById(deepId, undefined, {})).toBeUndefined();
    const owner = [...R.blocs.flatMap(b => b.systemes.flatMap(s => s.branches.map(x => x.id)))].find(id => stateById(deepId, undefined, { [id]: { clean: 1, last: now, due: now + 86400000 } as never }));
    expect(owner).toBeTruthy(); expect(stateById(deepId, { [deepId]: reviewCard(undefined, false, now) }, {})!.lapses).toBe(1);
  });
});
