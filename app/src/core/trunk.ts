/**
 * Le tronc : les positions que tu rencontres vraiment, une fiche par position.
 * Construit par scripts/trunk/build.mjs à partir du cours, de la base Lichess (blitz et rapide, 1800-2000) et de Stockfish.
 */
import data from '../data/trunk.json';
import rep from '../data/repertoire.json';
import values from '../data/lignes.json';
import type { BranchState, Color, Idea, PosState, Repertoire } from './types';
import { Chess, fenKey } from './chess';
import { classify, winPct } from './winpct';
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
const cardKnown = (s: PosState | undefined) => !!s && !!s.reps && (s.ivl ?? 0) >= 3;
export type CardStatus = 'new' | 'known' | 'due';
export const cardStatus = (s: PosState | undefined, now = Date.now()): CardStatus => (!s || !s.reps ? 'new' : cardKnown(s) && !posDue(s, now) ? 'known' : 'due');
/** Le résultat d'un passage : `good` du premier coup, `fail` sinon. */
export const reviewCard = (prev: PosState | undefined, ok: boolean, now = Date.now()): PosState => schedulePos(prev, (ok ? 'good' : 'fail') as PosResult, undefined, now);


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
/** Les phrases des positions plus lointaines, réécrites à la main (scripts/trunk/mots.json). */
const MOTS = (data as unknown as { mots?: Record<string, string> }).mots ?? {};
const ideaOf = (note: string | undefined) => { const t = (note ?? '').replace(/^\d*[.…]*\s*\S+(\s*[!?]+)?\s*:\s*/, ''); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
/** La phrase d'une position, par son identifiant. */
export const ideaAt = (id: string): string => BY_ID.get(id)?.idea ?? MOTS[id] ?? '';
/** Ce que le cours enseigne dans une position : sa phrase, et son coup quand la fiche est connue. Null hors du cours. */
export const taught = (side: Color, fen: string): { uci: string | null; idea: string } | null => { const id = hashId(side + fenKey(fen)), c = BY_ID.get(id) ?? DEEP.get(id), idea = c?.idea ?? MOTS[id]; return idea ? { uci: c?.uci ?? null, idea } : null; };
/** Les lignes d'un cours, telles que l'entraînement les joue. Calculé à la demande, une fois par cours. */
export function courseLines(sysId: string): CourseLine[] {
  const hit = BY_SYS.get(sysId); if (hit) return hit;
  const out: CourseLine[] = [];
  for (const b of REPERTOIRE.blocs) for (const sy of b.systemes) { if (sy.id !== sysId) continue;
    for (const br of sy.branches) { const g = new Chess(), path: TrunkCard[] = [], opp: (Via | undefined)[] = []; let prev: Via | undefined, ok = true;
      for (let k = 0; k < br.moves.length && ok; k++) { const m = br.moves[k];
        if ((k % 2 === 0) === (b.side === 'w')) { const fen = g.fen(), id = hashId(b.side + fenKey(fen)); let c = BY_ID.get(id) ?? DEEP.get(id);
          if (!c) { c = { id, side: b.side, fen, uci: m.uci, san: m.san, p: 0, idea: MOTS[id] ?? ideaOf(br.notes?.[k]), ok: br.ok?.[k] ?? [], reps: [], line: br.id, k, sys: sysId, last: prev?.uci ?? '', ply: k, deep: 1 }; DEEP.set(id, c); }
          if (c.uci !== m.uci) break;   // le cours joue ici un autre coup que la fiche : la ligne s'arrête à ce qui est commun
          path.push(c); opp.push(prev && c.via && c.via.uci === prev.uci ? c.via : prev); }
        else prev = { uci: m.uci, san: m.san, f: 0 };
        try { g.move(m.san); } catch { ok = false; } }
      // même découpe que l'index calculé à la construction (une position partagée garde le coup de sa première ligne)
      const cut = INDEX_BY_ID.get(br.id)?.ids.length ?? 0; path.length = Math.min(path.length, cut); opp.length = path.length;
      if (path.length) { const d = path.findIndex(c => c.deep); out.push({ id: br.id, titre: br.titre, sys: sysId, side: b.side, path, opp, deepFrom: d < 0 ? path.length : d }); } } }
  BY_SYS.set(sysId, out); return out;
}



/* ---------- une ouverture = une liste de lignes ---------- */

/** L'index des lignes du cours, calculé à la construction : pour chacune, ses positions (identifiants) depuis le coup 1. */
/** `x` : la ligne joue un autre coup que le cours à une position déjà prise par une autre ligne : elle ne se joue pas en entier, donc elle n'est pas listée. */
interface IndexedLine { s: string; id: string; ids: string[]; d: number; x?: 1 }
const INDEX = ((data as unknown as { lines?: IndexedLine[] }).lines ?? []), INDEX_BY_ID = new Map(INDEX.map(l => [l.id, l]));
/** Pour une position hors de l'arbre : la première ligne du cours qui y passe (c'est elle qui prête sa progression d'avant). */
const OWNER = new Map<string, string>(); for (const l of INDEX) for (let i = l.d; i < l.ids.length; i++) if (!OWNER.has(l.ids[i])) OWNER.set(l.ids[i], l.id);
/**
 * Le cours tel qu'une partie le parcourt : pour chaque ligne, ses coups depuis le coup 1 et l'identifiant de chacune de ses
 * positions. Sert à suivre une partie coup par coup sans la rejouer (voir played.ts).
 */
export function indexedCourse(): { sys: string; side: Color; sans: string[]; ids: string[] }[] {
  const by = new Map<string, { side: Color; sans: string[] }>();
  for (const b of REPERTOIRE.blocs) for (const sy of b.systemes) for (const br of sy.branches) by.set(br.id, { side: b.side, sans: br.moves.map(m => m.san) });
  // les lignes listées d'abord : une position partagée est rangée dans l'ouverture où on peut la rejouer
  return [...INDEX].sort((a, b) => (a.x ?? 0) - (b.x ?? 0)).flatMap(l => { const r = by.get(l.id); return r ? [{ sys: l.s, side: r.side, sans: r.sans, ids: l.ids }] : []; });
}
/** L'état d'une position par son identifiant : le sien, sinon celui hérité de sa ligne de cours déjà apprise. */
export function stateById(id: string, own: Record<string, PosState> | undefined, lines: Record<string, BranchState | undefined>): PosState | undefined {
  return cardState({ id, line: BY_ID.get(id)?.line ?? OWNER.get(id) ?? '' } as TrunkCard, own, lines);
}
/**
 * Une ligne d'une ouverture : une ligne du cours, avec son nom. `ids` : ses positions depuis le coup 1 ; `d` : le rang où
 * elle sort de l'arbre des positions fréquentes ; `end` : sa dernière position dans cet arbre (pour sa fréquence et sa vignette).
 */
export interface OpeningLine { key: string; ids: string[]; line: string; d: number; end?: TrunkCard; /** Rare : après les autres (un fil seulement). */ rare?: boolean }
/** Une variante : un chapitre du cours, avec ses lignes. `name` : « La Méran » ; `moves` : « 5.e3 Nbd7 6.Bd3 » quand le cours le dit. */
/** `f` : la part des parties de l'ouverture qui passent par cette variante (0 à 1) ; absente quand les statistiques ne la donnent pas. */
export interface Variant { name: string; moves: string; lines: OpeningLine[]; f?: number; /** L'idée que la variante apprend, quand l'ouverture a un fil. */ idea?: Idea; /** La faute adverse dont part toute l'idée. */ slip?: Slip }
const VAR_CACHE = new Map<string, Variant[]>(), CH = new Map<string, string>();
for (const b of REPERTOIRE.blocs) for (const sy of b.systemes) for (const br of sy.branches) if (br.ch) CH.set(br.id, br.ch);
const RARES = new Set(REPERTOIRE.blocs.flatMap(b => b.systemes.flatMap(s => (s.fil ? s.branches.filter(b => b.plus).map(b => b.id) : []))));
const OTHER = 'Autres lignes';
/**
 * Les variantes d'une ouverture (un ou plusieurs cours), de la plus jouée contre toi à la plus rare, et dans chacune ses
 * lignes dans le même ordre. Deux lignes qui passent par exactement les mêmes positions n'en font qu'une.
 */
export function variantsOf(sys: string[]): Variant[] {
  const ck = sys.join(','), hit = VAR_CACHE.get(ck); if (hit) return hit;
  const seenPath = new Set<string>(), groups = new Map<string, OpeningLine[]>();
  for (const l of INDEX) { if (!sys.includes(l.s) || l.x) continue; const k = l.ids.join(' '); if (seenPath.has(k)) continue; seenPath.add(k);
    const ch = CH.get(l.id) ?? OTHER, list = groups.get(ch) ?? []; if (!list.length) groups.set(ch, list);
    list.push({ key: `l:${l.id}`, ids: l.ids, line: l.id, d: l.d, end: l.d ? BY_ID.get(l.ids[l.d - 1]) : undefined }); }
  // La fréquence d'une variante est celle de la position où elle se sépare des autres (pas celle de sa dernière position :
  // une grande ligne va loin, donc finit sur une position rare, et se retrouvait classée derrière les coups de côté).
  // une position absente des statistiques est sous le seuil de l'arbre : elle passe après celles qu'on connaît
  const P = (id: string) => BY_ID.get(id)?.p ?? 0, RARE = 0.0009;
  /** La fréquence de la première position d'une ligne que `others` ne contient pas ; `known` : lue dans les statistiques, pas estimée. */
  const entry = (ids: string[], others: Set<string>) => { let prev = 0;
    for (const id of ids) { if (!others.has(id)) return P(id) ? { p: P(id), known: true } : { p: Math.min(prev / 10, RARE), known: false }; if (P(id)) prev = P(id); }
    return { p: Math.min(prev / 10, RARE), known: false }; };
  const all = [...groups.values()].flat(); let cp = 0; while (all.length && all.every(l => l.ids[cp] && l.ids[cp] === all[0].ids[cp])) cp++;
  const rootP = cp ? P(all[0].ids[cp - 1]) : 0;
  const out = [...groups.entries()].map(([ch, lines]) => { const cut = ch.indexOf(' : '), nm = cut > 0 ? ch.slice(cut + 3) : ch;
    const outside = new Set<string>(); for (const [k, ls] of groups) if (k !== ch) for (const l of ls) for (const id of l.ids) outside.add(id);
    const es = lines.map(l => entry(l.ids, outside)), best = es.reduce((a, e) => (e.p > a.p ? e : a), { p: 0, known: false });
    // dans la variante : là où deux lignes se séparent, d'abord la réponse la plus jouée contre toi ; sans mesure, l'ordre du cours
    const inner = lines.map((l, i) => ({ l, i })).sort((a, b) => { let k = 0; while (a.l.ids[k] && a.l.ids[k] === b.l.ids[k]) k++; return P(b.l.ids[k] ?? '') - P(a.l.ids[k] ?? '') || a.i - b.i; }).map(x => x.l);
    const v: Variant = { name: nm[0].toUpperCase() + nm.slice(1), moves: cut > 0 ? ch.slice(0, cut) : '', lines: inner };
    if (best.known && rootP && ch !== OTHER) v.f = Math.min(1, best.p / rootP);
    return { v, key: ch === OTHER ? -1 : best.p }; });
  const fil = filOf(sys), at = (ch: string) => fil!.findIndex(x => x.ch === ch);
  if (fil) { const keys = [...groups.keys()]; out.forEach((x, i) => { x.v.idea = fil[at(keys[i])]; x.v.lines = groups.get(keys[i])!.map(l => (RARES.has(l.line) ? { ...l, rare: true } : l)).sort((a, b) => +!!a.rare - +!!b.rare); x.key = -at(keys[i]); if (at(keys[i]) < 0) x.key = -99; }); }   // le fil a son ordre, et chaque idée aussi
  const res = out.map((x, i) => ({ ...x, i })).sort((a, b) => b.key - a.key || a.i - b.i).map(x => x.v);
  VAR_CACHE.set(ck, res);
  if (fil) { const v = valuesOf(sys), RANK = { main: 0, punish: 1, side: 2 }; for (const x of res) x.lines.sort((a, b) => +!!a.rare - +!!b.rare || RANK[v.get(a.line)!.role] - RANK[v.get(b.line)!.role]); }
  return res;
}
/** Le fil d'une ouverture : ses idées, dans l'ordre. `null` si elle n'en a pas encore. */
const FIL = new Map(REPERTOIRE.blocs.flatMap(b => b.systemes.flatMap(s => (s.fil ? [[s.id, s.fil] as const] : []))));
/** Une ouverture en plusieurs cours (la Sveshnikov) n'a qu'un fil : les idées de tous ses cours, de la plus fréquente à la plus rare. */
export const filOf = (sys: string[]): Idea[] | null => { const F = sys.flatMap(s => FIL.get(s) ?? []); return !F.length ? null : sys.length === 1 ? F : F.map((x, i) => ({ x, i })).sort((a, b) => (b.x.part ?? 0) - (a.x.part ?? 0) || a.i - b.i).map(o => o.x); };
/** Toutes les lignes d'une ouverture, variante après variante. */
export const openingLines = (sys: string[]): OpeningLine[] => variantsOf(sys).flatMap(v => v.lines);
export type LineStatus = 'new' | 'due' | 'done';
/* ---------- ce que vaut une ligne ---------- */

/**
 * Le rôle d'une ligne dans son idée : `main` la ligne principale (il joue juste, et c'est la plus fréquente) ; `punish` une réfutation
 * (il commet au moins une imprécision, et tu finis nettement mieux) ; `side` une autre bonne réponse.
 */
export type LineRole = 'main' | 'punish' | 'side';
/** Ce que tu en tires, d'après Stockfish à la fin de la ligne. */
export type LineGain = 'win' | 'plus' | 'edge' | 'even' | 'less';
/** Une faute de ta partie adverse, avec les mêmes seuils que l'analyse de tes parties : ?! dès 5 % de chances perdues, ? dès 10 %, ?? dès 20 %. */
export type SlipKind = 'inacc' | 'mistake' | 'blunder';
export interface Slip { k: SlipKind; /** L'évaluation avant et après son coup, de ton côté, en centièmes de pion. */ from: number; to: number; /** Le demi-coup. */ at: number }
export interface LineValue { role: LineRole; gain: LineGain; /** L'évaluation finale, de ton côté, en centièmes de pion (3000 : mat). */ e: number; /** La faute que la ligne punit. */ slip?: Slip }
/** L'évaluation de chaque position du cours, avant et après ton coup (scripts/trunk/roles.py). */
const EVAL = new Map<string, [number | null, number | null]>();
{ const D = values as { n: number; ev: (number | null)[] }; let i = 0; for (const l of INDEX) for (const id of l.ids) if (!EVAL.has(id)) { EVAL.set(id, [D.ev[2 * i] ?? null, D.ev[2 * i + 1] ?? null]); i++; } }
/** Ce que vaut la position, de ton côté : `0` quand c'est à toi, `1` après ton coup. */
export const evalAt = (id: string, after: 0 | 1): number | undefined => EVAL.get(id)?.[after] ?? undefined;
const START = 25, win = (cp: number) => winPct(cp, Math.abs(cp) >= 3000 ? cp : null);
/** Son coup, entre ta position d'avant (`prev`, aucune au premier coup des Blancs) et celle où il te laisse. */
export function slipBetween(prev: string | undefined, id: string, at = 0): Slip | undefined {
  const from = prev ? evalAt(prev, 1) : -START, to = evalAt(id, 0); if (from == null || to == null) return undefined;
  return slipOfEvals(from, to, at);
}
/** La même faute, lue sur deux évaluations de ton côté : avant et après son coup. */
export function slipOfEvals(from: number, to: number, at = 0): Slip | undefined { const k = classify(win(to) - win(from)); return k === 'best' || k === 'good' ? undefined : { k, from, to, at }; }
export const gainOf = (e: number): LineGain => (e >= 150 ? 'win' : e >= 50 ? 'plus' : e >= 20 ? 'edge' : e >= -45 ? 'even' : 'less');
/**
 * La fréquence de chaque ligne : à chaque embranchement, celle de la réponse adverse sur Lichess. Une réponse
 * absente du relevé y pèse moins de 8 % : on compte 4 ; sans aucun relevé à cet endroit, les réponses se partagent également.
 */
const LINE_W = new Map<string, Map<string, number>>();
/** Dans combien d'ouvertures une position apparaît : avant que l'ouverture se sépare des autres, une réponse compte pour sa part de toutes les parties. */
const IN_SYS = new Map<string, Set<string>>(); for (const l of INDEX) if (!l.x) for (const id of l.ids) { const s = IN_SYS.get(id); if (s) s.add(l.s); else IN_SYS.set(id, new Set([l.s])); }
const LINE_MOVES = new Map(REPERTOIRE.blocs.flatMap(b => b.systemes.flatMap(s => s.branches.map(x => [x.id, { side: b.side, m: x.moves }] as const))));
function lineWeights(sys: string[]) {
  const ck = sys.join(','), hit = LINE_W.get(ck); if (hit) return hit;
  const w = new Map<string, number>();
  /** La fréquence (en %) de la réponse adverse qui mène à la k-ième position d'une ligne. */
  const freq = (l: OpeningLine, k: number): number | undefined => { const c = k ? BY_ID.get(l.ids[k - 1]) : undefined, x = LINE_MOVES.get(l.line); if (!c || !x) return undefined;
    const u = x.m[2 * k - (x.side === 'w' ? 1 : 0)]?.uci; return edgesOf(c).find(e => e.to.id === l.ids[k])?.f || c.reps.find(r => r.uci === u)?.p || undefined; };
  const share = (ls: OpeningLine[], k: number, part: number) => {
    const here = ls.filter(l => l.ids.length <= k), next = new Map<string, OpeningLine[]>();
    for (const l of ls) if (l.ids.length > k) { const g = next.get(l.ids[k]); if (g) g.push(l); else next.set(l.ids[k], [l]); }
    if (!next.size) { for (const l of here) w.set(l.line, part / here.length); return; }
    const G = [...next.values()], outside = k > 0 && [...(IN_SYS.get(ls[0].ids[k - 1]) ?? [])].some(s => !sys.includes(s));
    if (G.length === 1 && !here.length && !outside) { share(G[0], k + 1, part); return; }
    const ps = G.map(g => freq(g[0], k)), some = ps.some(p => p);
    const v = ps.map(p => p ?? (some || outside ? 4 : 1)), stop = here.length ? (some || outside ? 4 : 1) : 0, sum = outside ? 100 : v.reduce((a, b) => a + b, stop);
    for (const l of here) w.set(l.line, part * stop / sum / here.length);
    G.forEach((g, i) => share(g, k + 1, part * v[i] / sum));
  };
  share(openingLines(sys).filter(l => !l.rare), 0, 1);
  const tot = [...w.values()].reduce((a, b) => a + b, 0) || 1; for (const [k, x] of w) w.set(k, x / tot);
  LINE_W.set(ck, w); return w;
}
const VALUES = new Map<string, Map<string, LineValue>>();
export function valuesOf(sys: string[]): Map<string, LineValue> {
  const ck = sys.join(','), hit = VALUES.get(ck); if (hit) return hit;
  const V = variantsOf(sys), w = lineWeights(sys), all = V.flatMap(v => v.lines), out = new Map<string, LineValue>();
  // une erreur commune à toute l'ouverture (1…e5 dans l'Englund) n'est pas la réfutation d'une ligne : c'est le sujet
  let cp = 0; while (all.length > 1 && all.every(l => l.ids[cp] && l.ids[cp] === all[0].ids[cp])) cp++;
  const white = (cardById(all[0]?.ids[0] ?? '')?.side ?? 'w') === 'w', worse = (a: Slip | undefined, b: Slip) => !a || win(b.to) - win(b.from) > win(a.to) - win(a.from);
  for (const v of V) {
    // de même, une faute commune à toute l'idée (« il sacrifie en f7 ») est son sujet : elle se lit sur l'idée, pas sur chaque ligne
    const others = new Set(V.filter(o => o !== v).flatMap(o => o.lines.flatMap(l => l.ids))); let ci = 0; while (v.lines.length > 1 && v.lines.every(l => l.ids[ci] && l.ids[ci] === v.lines[0].ids[ci])) ci++;
    const L = v.lines.map(l => { const own = Math.max(ci, l.ids.findIndex(x => !others.has(x)) + 1), e = evalAt(l.ids[l.ids.length - 1], 1) ?? 0; let slip: Slip | undefined, subject: Slip | undefined;
      for (let i = Math.max(cp, white ? 1 : 0); i < l.ids.length; i++) { const s = slipBetween(l.ids[i - 1], l.ids[i], white ? 2 * i - 1 : 2 * i); if (!s) continue; if (i < own) { if (worse(subject, s)) subject = s; } else if (worse(slip, s)) slip = s; }
      return { l, e, slip, subject }; });
    const fine = L.filter(x => !x.slip && !x.l.rare), sound = fine.length ? fine : L.filter(x => !x.l.rare), main = sound.reduce<typeof L[number] | null>((a, x) => (!a || (w.get(x.l.line) ?? 0) > (w.get(a.l.line) ?? 0) + 1e-9 ? x : a), null);
    if (L.length && L.every(x => x.subject)) v.slip = L[0].subject;
    for (const x of L) out.set(x.l.line, { role: x === main ? 'main' : x.slip && x.e >= 80 ? 'punish' : 'side', gain: gainOf(x.e), e: x.e, slip: x.slip });
  }
  VALUES.set(ck, out); return out;
}
/** Sur dix parties où tu suis le cours, combien te laissent mieux (au moins un demi-pion). */
export const betterShare = (sys: string[]): number => { const v = valuesOf(sys); let a = 0; for (const [id, x] of lineWeights(sys)) if (/win|plus/.test(v.get(id)?.gain ?? '')) a += x; return a; };
/** La part des parties d'une ouverture qui passe par chaque ligne. */
export const weightOf = (sys: string[], line: string): number => lineWeights(sys).get(line) ?? 0;
/**
 * Une révision ne se déclenche que sur les positions que tu rencontres vraiment : celles de l'arbre. Les positions plus
 * profondes d'une ligne se rejouent avec elle, mais ne la rendent jamais « à revoir » à elles seules.
 */
const asksReview = (id: string) => BY_ID.has(id);
/** Où en est une ligne : `new` tant qu'une de ses positions n'a jamais été jouée, `due` si une position de l'arbre est à revoir, sinon `done` (apprise). */
export function statusOfLine(ids: string[], st: (id: string) => PosState | undefined, now = Date.now()): LineStatus {
  let due = false; for (const id of ids) { const s = st(id); if (!seen(s)) return 'new'; if (asksReview(id) && posDue(s, now)) due = true; }
  return due ? 'due' : 'done';
}
/**
 * Les lignes à réviser, sans doublon : on avance dans la liste et on ne garde une ligne que si elle a une position due
 * (dans l'arbre) qu'aucune ligne déjà gardée ne revoit. Le compte affiché est donc celui des lignes qu'on te fera vraiment jouer.
 */
export function linesToReview(lines: OpeningLine[], st: (id: string) => PosState | undefined, now = Date.now()): OpeningLine[] {
  const out: OpeningLine[] = [], covered = new Set<string>();
  for (const l of lines) { if (l.ids.some(id => !seen(st(id)))) continue;   // pas encore apprise : ce n'est pas de la révision
    if (!l.ids.some(id => asksReview(id) && !covered.has(id) && posDue(st(id), now))) continue; out.push(l); for (const id of l.ids) covered.add(id); }
  return out;
}
/** Le chemin jouable d'une ligne : ses fiches et les coups adverses. (Rejoue le cours concerné.) */
export function playable(l: OpeningLine): { path: TrunkCard[]; opp: (Via | undefined)[] } | null {
  const idx = INDEX_BY_ID.get(l.line), cl = idx ? courseLines(idx.s).find(x => x.id === l.line) : undefined;
  return cl ? { path: cl.path, opp: cl.opp } : null;
}
/** Le cours qui enseigne la position (à toi de jouer), s'il y en a un : une réponse absente d'une ouverture peut être le sujet d'une autre. */
export function courseAt(side: Color, fen: string): string | null { const id = hashId(side + fenKey(fen)); return INDEX.find(l => !l.x && l.ids.includes(id))?.s ?? null; }
