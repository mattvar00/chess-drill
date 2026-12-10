/**
 * Le tronc : les positions que tu rencontres vraiment, une fiche par position.
 * Construit par scripts/trunk/build.mjs à partir du cours, de la base Lichess (blitz et rapide, 1800-2000) et de Stockfish.
 */
import data from '../data/trunk.json';
import rep from '../data/repertoire.json';
import type { BranchState, Color, PosState, Repertoire } from './types';
import { Chess, fenKey } from './chess';
import { posDue, schedulePos, type PosResult } from './schedule';

export interface TrunkCard {
  id: string; side: Color; fen: string;
  /** Ton coup, celui du cours. */
  uci: string; san: string;
  /** Part de tes parties avec cette couleur qui arrive à la position (0 à 1). */
  p: number;
  /** L'idée du coup, en une phrase. */
  idea: string;
  /** Coups que le moteur juge aussi bons : ils ne comptent pas comme une faute. */
  ok: string[];
  /** Ce que jouent ensuite les adversaires, en pourcentage des parties. */
  reps: { uci: string; san: string; p: number }[];
  /** D'où vient la fiche : la variante du cours et le demi-coup. */
  line: string; k: number;
  /** Le cours (l'ouverture) où la fiche est rangée. */
  sys: string;
  /** Le dernier coup adverse, et le nombre de demi-coups joués avant la position. */
  last: string; ply: number;
  /** L'arbre : la fiche d'avant (absente au premier coup), et le coup adverse qui mène d'elle à celle-ci. */
  par?: string; via?: Via;
  /** Les réponses adverses qui rejoignent une position rangée dans une autre branche (transpositions). */
  joins?: { uci: string; san: string; f: number; to: string }[];
  /** Sous le seuil du tronc, mais gardée : c'est la suite principale d'une ligne, prolongée de quelques coups. */
  ext?: 1;
  /** Hors de l'arbre : une position plus profonde du cours (« aller plus loin »), sans fréquence connue. */
  deep?: 1;
}
/**
 * Un coup adverse : sa part des parties (en %), et, seulement quand « le plus joué » et « le meilleur » se séparent,
 * ce qu'il est : `weak` moins bon que le meilleur coup (`alt`), `best` le meilleur alors qu'un autre (`alt`) est plus joué.
 */
export interface Via { uci: string; san: string; f: number; q?: 'weak' | 'best'; top?: 1; alt?: string }

/** Seuil du tronc : une position compte si elle arrive dans au moins 0,5 % de tes parties avec cette couleur. */
export const TRUNK_MIN = 0.005;
const ALL = (data as { cards: TrunkCard[] }).cards;
/** Les fiches du tronc, de la plus fréquente à la plus rare. */
export const trunk = (min = TRUNK_MIN): TrunkCard[] => ALL.filter(c => c.p >= min);
/** Les fiches d'un cours. */
export const trunkOf = (sys: string, min = TRUNK_MIN): TrunkCard[] => trunk(min).filter(c => c.sys === sys);
/** Un coup joué dans la position de la fiche compte-t-il comme bon ? */
export const trunkOk = (c: TrunkCard, uci: string): boolean => uci === c.uci || c.ok.includes(uci);

/* ---------- la révision, position par position ---------- */

/** Nombre de positions d'une séance : environ cinq minutes. */
export const SESSION_SIZE = 8;
/** Au plus tant de positions jamais vues par séance, pour que la séance reste faisable. */
export const SESSION_NEW = 4;
const DAY = 86400000;

/**
 * L'état d'une fiche. Tant qu'elle n'a jamais été jouée en séance, on reprend ce que tu sais déjà :
 * une variante du cours réussie au moins une fois valide les positions du tronc qu'elle traverse.
 */
export function cardState(c: TrunkCard, own: Record<string, PosState> | undefined, lines: Record<string, BranchState | undefined>): PosState | undefined {
  const s = own?.[c.id]; if (s) return s;
  const l = lines[c.line]; if (!l || !l.clean) return undefined;
  return { reps: 1, ivl: Math.max(3, Math.round(l.ivl || 3)), ease: l.ease || 2.3, lapses: 0, last: l.last, due: l.due || l.last + 3 * DAY, done: true };
}
/** Une position est sue quand son dernier passage est réussi (l'intervalle repart à un jour après une faute). */
export const cardKnown = (s: PosState | undefined) => !!s && !!s.reps && (s.ivl ?? 0) >= 3;
export type CardStatus = 'new' | 'known' | 'due';
export const cardStatus = (s: PosState | undefined, now = Date.now()): CardStatus => (!s || !s.reps ? 'new' : cardKnown(s) && !posDue(s, now) ? 'known' : 'due');

/**
 * La séance du jour : d'abord les positions à revoir (les plus fréquentes et les plus ratées en tête),
 * puis quelques positions jamais vues, de la plus fréquente à la plus rare. Elle a toujours la même taille :
 * ce qui déborde attend demain.
 */
export function sessionQueue(cards: TrunkCard[], stateOf: (c: TrunkCard) => PosState | undefined, now = Date.now(), size = SESSION_SIZE, maxNew = SESSION_NEW): TrunkCard[] {
  const due: TrunkCard[] = [], fresh: TrunkCard[] = [];
  for (const c of cards) { const s = stateOf(c); if (!s || !s.reps) fresh.push(c); else if (posDue(s, now)) due.push(c); }
  const weight = (c: TrunkCard) => c.p * (1 + (stateOf(c)?.lapses || 0));
  due.sort((a, b) => weight(b) - weight(a)); fresh.sort((a, b) => b.p - a.p);
  const nNew = Math.min(fresh.length, Math.max(maxNew, size - due.length)), nDue = Math.min(due.length, size - Math.min(nNew, maxNew));
  return [...due.slice(0, nDue), ...fresh.slice(0, size - nDue)].slice(0, size);
}
/** Le résultat d'un passage : `good` du premier coup, `fail` sinon. */
export const reviewCard = (prev: PosState | undefined, ok: boolean, now = Date.now()): PosState => schedulePos(prev, (ok ? 'good' : 'fail') as PosResult, undefined, now);
/** Où tu en es : positions sues, positions à revoir aujourd'hui, positions qui reviendront d'ici demain soir. */
export function trunkCount(cards: TrunkCard[], stateOf: (c: TrunkCard) => PosState | undefined, now = Date.now()): { total: number; known: number; due: number; fresh: number; tomorrow: number } {
  let known = 0, due = 0, fresh = 0, tomorrow = 0;
  for (const c of cards) { const s = stateOf(c); if (!s || !s.reps) { fresh++; continue; } if (cardKnown(s)) known++; if (posDue(s, now)) due++; else if ((s.due ?? 0) <= now + DAY) tomorrow++; }
  return { total: cards.length, known, due, fresh, tomorrow };
}


/* ---------- l'arbre : les lignes depuis le coup 1 ---------- */

/** Les fiches de l'arbre : le tronc, et les suites principales prolongées de quelques coups. */
const TREE = ALL.filter(c => c.p >= TRUNK_MIN || c.ext);
const BY_ID = new Map(TREE.map(c => [c.id, c]));
const KIDS = new Map<string, TrunkCard[]>();
for (const c of TREE) if (c.par && BY_ID.has(c.par)) { const l = KIDS.get(c.par); if (l) l.push(c); else KIDS.set(c.par, [c]); }
for (const l of KIDS.values()) l.sort((a, b) => b.p - a.p);
export const tree = (): TrunkCard[] => TREE;
export const cardById = (id: string): TrunkCard | undefined => BY_ID.get(id);
/** Les positions qui suivent une fiche dans sa branche, de la réponse adverse la plus jouée à la plus rare. */
export const kidsOf = (c: TrunkCard): TrunkCard[] => KIDS.get(c.id) ?? [];
/** Le chemin depuis le coup 1 jusqu'à la fiche, elle comprise. */
export function pathTo(c: TrunkCard): TrunkCard[] { const out = [c]; for (let a = c.par ? BY_ID.get(c.par) : undefined; a; a = a.par ? BY_ID.get(a.par) : undefined) out.unshift(a); return out; }
export interface Edge { uci: string; san: string; f: number; to: TrunkCard; via?: Via }
/** Tout ce que l'adversaire peut jouer après une fiche et qui mène à une autre fiche : sa branche, et les transpositions. */
export function edgesOf(c: TrunkCard): Edge[] {
  const out: Edge[] = kidsOf(c).map(k => ({ uci: k.via!.uci, san: k.via!.san, f: k.via!.f, to: k, via: k.via }));
  for (const j of c.joins ?? []) { const to = BY_ID.get(j.to); if (to) out.push({ uci: j.uci, san: j.san, f: j.f, to }); }
  return out;
}
/** Les lignes d'un ensemble de cours (ou de tout l'arbre) : chaque chemin du coup 1 jusqu'à une dernière position. */
export function linesOf(sys?: string[]): TrunkCard[][] {
  const inScope = (c: TrunkCard) => !sys || sys.includes(c.sys);
  return TREE.filter(c => inScope(c) && !kidsOf(c).some(inScope)).map(pathTo);
}
const seen = (s: PosState | undefined) => !!s && !!s.reps;
/**
 * Les lignes à apprendre dans une séance. On prend d'abord la ligne dont la première position jamais vue est la plus
 * fréquente, puis les autres lignes de la même ouverture, jusqu'à avoir `budget` positions nouvelles (au moins une ligne).
 */
export function learnLines(lines: TrunkCard[][], stateOf: (c: TrunkCard) => PosState | undefined, budget = SESSION_NEW): TrunkCard[][] {
  const fresh = (c: TrunkCard) => !seen(stateOf(c)), covered = new Set<string>(), out: TrunkCard[][] = [], rest = lines.filter(l => l.some(fresh));
  let n = 0;
  while (rest.length && n < budget) {
    let best = -1, bi = -1;
    rest.forEach((l, i) => { const f = l.find(c => fresh(c) && !covered.has(c.id)); if (!f) return;
      const end = l[l.length - 1], same = out.length ? (end.sys === out[0][out[0].length - 1].sys ? 20 : l[0].side === out[0][0].side ? 10 : 0) : 0, sc = same + f.p + end.p * 1e-3;
      if (sc > best) { best = sc; bi = i; } });
    if (bi < 0) break;
    const l = rest.splice(bi, 1)[0]; out.push(l);
    for (const c of l) { if (fresh(c) && !covered.has(c.id)) n++; covered.add(c.id); }
  }
  return out;
}
/**
 * Les parties de révision : pour chaque position à revoir (la plus fréquente et la plus ratée d'abord), le chemin qui y
 * mène. Une partie revoit au passage toutes les positions qu'elle traverse : on ne les prend pas deux fois.
 */
export function reviewTargets(cards: TrunkCard[], stateOf: (c: TrunkCard) => PosState | undefined, now = Date.now(), max = 4): TrunkCard[] {
  const due = cards.filter(c => { const s = stateOf(c); return seen(s) && posDue(s, now); }), weight = (c: TrunkCard) => c.p * (1 + (stateOf(c)?.lapses || 0));
  // la plus profonde d'abord dans chaque branche : la partie qui va jusqu'à elle revoit aussi celles d'avant
  const inPath = new Set<string>(); for (const c of due) for (const a of pathTo(c)) if (a !== c) inPath.add(a.id);
  return due.filter(c => !inPath.has(c.id)).sort((a, b) => weight(b) - weight(a)).slice(0, max);
}
/** Des parties libres, quand rien n'est à revoir : des positions déjà vues, tirées selon leur fréquence. */
export function freeTargets(cards: TrunkCard[], stateOf: (c: TrunkCard) => PosState | undefined, n = 3, rnd: () => number = Math.random): TrunkCard[] {
  const pool = cards.filter(c => seen(stateOf(c)) && !kidsOf(c).some(k => seen(stateOf(k)))), out: TrunkCard[] = [];
  while (pool.length && out.length < n) { let r = rnd() * pool.reduce((a, c) => a + c.p, 0), i = 0; while (i < pool.length - 1 && (r -= pool[i].p) > 0) i++; out.push(pool.splice(i, 1)[0]); }
  return out;
}
/**
 * En partie, le coup adverse après une fiche : tiré selon sa fréquence, parmi ceux qui mènent à une position déjà vue.
 * `null` : la partie s'arrête là (tu n'as pas encore appris la suite, ou l'arbre s'arrête).
 */
export function drawReply(c: TrunkCard, stateOf: (c: TrunkCard) => PosState | undefined, rnd: () => number = Math.random): Edge | null {
  const es = edgesOf(c).filter(e => seen(stateOf(e.to))); if (!es.length) return null;
  let r = rnd() * es.reduce((a, e) => a + e.f, 0), i = 0; while (i < es.length - 1 && (r -= es[i].f) > 0) i++;
  return es[i];
}
/** Faut-il déplacer la date de révision ? Oui si la position était nouvelle ou à revoir, ou si tu t'es trompé : une position sue rejouée en passant ne bouge pas. */
export const shouldReschedule = (s: PosState | undefined, ok: boolean, now = Date.now()): boolean => !ok || cardStatus(s, now) !== 'known';


/* ---------- aller plus loin : le reste du cours, dans le même entraînement ---------- */

/**
 * Une ligne du cours vue comme une suite de fiches depuis le coup 1 : celles de l'arbre tant que la position y est,
 * puis des fiches « plus loin » fabriquées à la volée (même identifiant qu'une fiche de l'arbre : la position).
 * `opp[i]` est le coup adverse joué juste avant `path[i]`, `deepFrom` l'indice de la première fiche hors de l'arbre.
 */
export interface CourseLine { id: string; titre: string; sys: string; side: Color; path: TrunkCard[]; opp: (Via | undefined)[]; deepFrom: number }
const REPERTOIRE = rep as unknown as Repertoire;
const hashId = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const DEEP = new Map<string, TrunkCard>(), BY_SYS = new Map<string, CourseLine[]>();
const ideaOf = (note: string | undefined) => { const t = (note ?? '').replace(/^\d*[.…]*\s*\S+(\s*[!?]+)?\s*:\s*/, ''); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
/** Les lignes d'un cours, telles que l'entraînement les joue. Calculé à la demande, une fois par cours. */
export function courseLines(sysId: string): CourseLine[] {
  const hit = BY_SYS.get(sysId); if (hit) return hit;
  const out: CourseLine[] = [];
  for (const b of REPERTOIRE.blocs) for (const sy of b.systemes) { if (sy.id !== sysId) continue;
    for (const br of sy.branches) { const g = new Chess(), path: TrunkCard[] = [], opp: (Via | undefined)[] = []; let prev: Via | undefined, ok = true;
      for (let k = 0; k < br.moves.length && ok; k++) { const m = br.moves[k];
        if ((k % 2 === 0) === (b.side === 'w')) { const fen = g.fen(), id = hashId(b.side + fenKey(fen)); let c = BY_ID.get(id) ?? DEEP.get(id);
          if (!c) { c = { id, side: b.side, fen, uci: m.uci, san: m.san, p: 0, idea: ideaOf(br.notes?.[k]), ok: [], reps: [], line: br.id, k, sys: sysId, last: prev?.uci ?? '', ply: k, deep: 1 }; DEEP.set(id, c); }
          if (c.uci !== m.uci) break;   // le cours joue ici un autre coup que la fiche : la ligne s'arrête à ce qui est commun
          path.push(c); opp.push(prev && c.via && c.via.uci === prev.uci ? c.via : prev); }
        else prev = { uci: m.uci, san: m.san, f: 0 };
        try { g.move(m.san); } catch { ok = false; } }
      // même découpe que l'index calculé à la construction (une position partagée garde le coup de sa première ligne)
      const cut = INDEX_BY_ID.get(br.id)?.ids.length ?? 0; path.length = Math.min(path.length, cut); opp.length = path.length;
      if (path.length) { const d = path.findIndex(c => c.deep); out.push({ id: br.id, titre: br.titre, sys: sysId, side: b.side, path, opp, deepFrom: d < 0 ? path.length : d }); } } }
  BY_SYS.set(sysId, out); return out;
}
/** Une fiche, de l'arbre ou plus loin (les fiches « plus loin » n'existent qu'une fois leur cours parcouru par `courseLines`). */
export const anyCard = (id: string): TrunkCard | undefined => BY_ID.get(id) ?? DEEP.get(id);
/**
 * Les lignes qui vont plus loin que l'arbre, pour un ensemble de cours : celles qui prolongent les positions les plus
 * fréquentes d'abord, puis dans l'ordre du cours. Deux lignes qui s'arrêtent aux mêmes positions n'en font qu'une.
 */
export function deepLines(sys: string[]): CourseLine[] {
  const seenEnd = new Set<string>(), all = sys.flatMap(courseLines).filter(l => l.deepFrom < l.path.length)
    .filter(l => { const k = l.path.map(c => c.id).join(' '); if (seenEnd.has(k)) return false; seenEnd.add(k); return true; });
  const w = (l: CourseLine) => (l.deepFrom ? l.path[l.deepFrom - 1].p : 0);
  return all.map((l, i) => ({ l, i })).sort((a, b) => w(b.l) - w(a.l) || a.i - b.i).map(x => x.l);
}
/** Parmi des lignes « plus loin », celles à apprendre maintenant : dans l'ordre, jusqu'à `budget` positions jamais vues. */
export function deepLearn(lines: CourseLine[], stateOf: (c: TrunkCard) => PosState | undefined, budget = SESSION_SIZE): CourseLine[] {
  const out: CourseLine[] = [], covered = new Set<string>(); let n = 0;
  for (const l of lines) { if (n >= budget) break; const fresh = l.path.filter(c => !seen(stateOf(c)) && !covered.has(c.id)); if (!fresh.length) continue; out.push(l); n += fresh.length; for (const c of l.path) covered.add(c.id); }
  return out;
}
/** Parmi des lignes « plus loin », celles qui ont une position profonde à revoir : coupées à la dernière position due. */
export function deepDue(lines: CourseLine[], stateOf: (c: TrunkCard) => PosState | undefined, now = Date.now(), max = 2): CourseLine[] {
  const out: CourseLine[] = [], covered = new Set<string>();
  for (const l of lines) { if (out.length >= max) break; let last = -1;
    l.path.forEach((c, i) => { const s = stateOf(c); if (c.deep && !covered.has(c.id) && seen(s) && posDue(s, now)) last = i; });
    if (last < 0) continue; out.push({ ...l, path: l.path.slice(0, last + 1), opp: l.opp.slice(0, last + 1) }); for (const c of l.path) covered.add(c.id); }
  return out;
}
/** Où en est une ligne : `new` s'il reste une position jamais vue, `due` s'il y en a une à revoir, sinon `known`. */
export function lineStatus(path: TrunkCard[], stateOf: (c: TrunkCard) => PosState | undefined, now = Date.now()): CardStatus {
  let due = false; for (const c of path) { const st = cardStatus(stateOf(c), now); if (st === 'new') return 'new'; if (st === 'due') due = true; }
  return due ? 'due' : 'known';
}


/* ---------- une ouverture = une liste de lignes ---------- */

/** L'index des lignes du cours, calculé à la construction : pour chacune, ses positions (identifiants) depuis le coup 1. */
interface IndexedLine { s: string; id: string; ids: string[]; d: number }
const INDEX = ((data as unknown as { lines?: IndexedLine[] }).lines ?? []), INDEX_BY_ID = new Map(INDEX.map(l => [l.id, l]));
/** Pour une position hors de l'arbre : la première ligne du cours qui y passe (c'est elle qui prête sa progression d'avant). */
const OWNER = new Map<string, string>(); for (const l of INDEX) for (let i = l.d; i < l.ids.length; i++) if (!OWNER.has(l.ids[i])) OWNER.set(l.ids[i], l.id);
/** L'état d'une position par son identifiant : le sien, sinon celui hérité de sa ligne de cours déjà apprise. */
export function stateById(id: string, own: Record<string, PosState> | undefined, lines: Record<string, BranchState | undefined>): PosState | undefined {
  return cardState({ id, line: BY_ID.get(id)?.line ?? OWNER.get(id) ?? '' } as TrunkCard, own, lines);
}
/**
 * Une ligne d'une ouverture : une ligne du cours, avec son nom. `ids` : ses positions depuis le coup 1 ; `d` : le rang où
 * elle sort de l'arbre des positions fréquentes ; `end` : sa dernière position dans cet arbre (pour sa fréquence et sa vignette).
 */
export interface OpeningLine { key: string; ids: string[]; line: string; d: number; end?: TrunkCard }
/** Une variante : un chapitre du cours, avec ses lignes. `name` : « La Méran » ; `moves` : « 5.e3 Nbd7 6.Bd3 » quand le cours le dit. */
export interface Variant { name: string; moves: string; lines: OpeningLine[] }
const VAR_CACHE = new Map<string, Variant[]>(), CH = new Map<string, string>();
for (const b of REPERTOIRE.blocs) for (const sy of b.systemes) for (const br of sy.branches) if (br.ch) CH.set(br.id, br.ch);
const OTHER = 'Autres lignes';
/**
 * Les variantes d'une ouverture (un ou plusieurs cours), de la plus jouée contre toi à la plus rare, et dans chacune ses
 * lignes dans le même ordre. Deux lignes qui passent par exactement les mêmes positions n'en font qu'une.
 */
export function variantsOf(sys: string[]): Variant[] {
  const ck = sys.join(','), hit = VAR_CACHE.get(ck); if (hit) return hit;
  const seenPath = new Set<string>(), w = (l: OpeningLine) => l.end?.p ?? 0, groups = new Map<string, OpeningLine[]>();
  for (const l of INDEX) { if (!sys.includes(l.s)) continue; const k = l.ids.join(' '); if (seenPath.has(k)) continue; seenPath.add(k);
    const ch = CH.get(l.id) ?? OTHER, list = groups.get(ch) ?? []; if (!list.length) groups.set(ch, list);
    list.push({ key: `l:${l.id}`, ids: l.ids, line: l.id, d: l.d, end: l.d ? BY_ID.get(l.ids[l.d - 1]) : undefined }); }
  const out: Variant[] = [...groups.entries()].map(([ch, lines]) => { const cut = ch.indexOf(' : '), nm = cut > 0 ? ch.slice(cut + 3) : ch;
    return { name: nm[0].toUpperCase() + nm.slice(1), moves: cut > 0 ? ch.slice(0, cut) : '', lines: lines.map((l, i) => ({ l, i })).sort((a, b) => w(b.l) - w(a.l) || a.i - b.i).map(x => x.l) }; });
  const top = (v: Variant) => (v.name === OTHER ? -1 : Math.max(...v.lines.map(w)));
  out.sort((a, b) => top(b) - top(a)); VAR_CACHE.set(ck, out); return out;
}
/** Toutes les lignes d'une ouverture, variante après variante. */
export const openingLines = (sys: string[]): OpeningLine[] => variantsOf(sys).flatMap(v => v.lines);
export type LineStatus = 'new' | 'due' | 'done';
/** Où en est une ligne : `new` tant qu'une de ses positions n'a jamais été jouée, `due` si l'une est à revoir, sinon `done` (apprise). */
export function statusOfLine(ids: string[], st: (id: string) => PosState | undefined, now = Date.now()): LineStatus {
  let due = false; for (const id of ids) { const s = st(id); if (!seen(s)) return 'new'; if (posDue(s, now)) due = true; }
  return due ? 'due' : 'done';
}
/** La ligne à apprendre maintenant : la première de la liste qui a encore une position jamais jouée. */
export const nextToLearn = (lines: OpeningLine[], st: (id: string) => PosState | undefined): OpeningLine | undefined => lines.find(l => statusOfLine(l.ids, st) === 'new');
/**
 * Les lignes à réviser, sans doublon : on avance dans la liste et on ne garde une ligne que si elle a une position due
 * qu'aucune ligne déjà gardée ne revoit. Le compte affiché est donc celui des lignes qu'on te fera vraiment jouer.
 */
export function linesToReview(lines: OpeningLine[], st: (id: string) => PosState | undefined, now = Date.now()): OpeningLine[] {
  const out: OpeningLine[] = [], covered = new Set<string>();
  for (const l of lines) { if (l.ids.some(id => !seen(st(id)))) continue;   // pas encore apprise : ce n'est pas de la révision
    if (!l.ids.some(id => !covered.has(id) && posDue(st(id), now))) continue; out.push(l); for (const id of l.ids) covered.add(id); }
  return out;
}
/** Le chemin jouable d'une ligne : ses fiches et les coups adverses. (Rejoue le cours concerné.) */
export function playable(l: OpeningLine): { path: TrunkCard[]; opp: (Via | undefined)[] } | null {
  const idx = INDEX_BY_ID.get(l.line), cl = idx ? courseLines(idx.s).find(x => x.id === l.line) : undefined;
  return cl ? { path: cl.path, opp: cl.opp } : null;
}
