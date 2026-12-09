import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import rep from '../src/data/repertoire.json';
import { trunk, trunkOf, trunkOk, TRUNK_MIN, cardState, cardKnown, cardStatus, sessionQueue, reviewCard, trunkCount, SESSION_SIZE, SESSION_NEW } from '../src/core/trunk';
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
