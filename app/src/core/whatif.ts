/**
 * « Et s'il dévie ? » : les autres lignes de la même idée, là où elles se séparent de celle que tu viens de jouer.
 * La fréquence vient des parties de ton niveau, le compte de tes propres parties.
 */
import { playable, weightOf, type TrunkCard, type Variant, type Via } from './trunk';
import { Chess, fenKey, tryMove, uciOf } from './chess';

export interface WhatIf {
  /** Le rang, dans la ligne, de ton coup après lequel il s'écarte. */
  at: number;
  uci: string; san: string;
  /** Part des parties de ton niveau où il joue ce coup, en %. */
  f: number;
  /** La position qui en sort, avec ta réponse du cours. */
  card: TrunkCard;
  /** Tes parties qui sont passées par là. */
  met: number;
  /** La ligne sur laquelle la partie continue, et ses positions d'après (quatre au plus). */
  line?: string; rest?: { card: TrunkCard; via: Via }[];
  /** Une position à reconnaître : ses coups depuis le début (le dernier est le sien), et les coups tentants qui échouent. */
  sans?: string[]; non?: Record<string, string>; mine?: string;
}
/** Une position reconnue sans rejouer la partie : les mêmes coups blancs et les mêmes coups noirs, dans n'importe quel ordre. */
const bag = (sans: string[]): string => { const m = sans.map(s => s.replace(/[+#]/g, '')); return [m.filter((_, i) => i % 2 === 0).sort().join(' '), m.filter((_, i) => i % 2).sort().join(' ')].join('|'); };

/** Un écart tombe après ton 3e coup au moins : avant, c'est une autre ouverture, pas une surprise dans celle-ci. */
const DEEP = 3;
/**
 * Les vraies variantes d'une ligne : les endroits où une autre ligne de la même idée s'en sépare, plus loin dans les coups. Il y joue
 * autre chose, et la partie continue sur cette autre ligne (`rest`). D'abord ce qu'on te joue le plus et ce que tu as déjà rencontré,
 * à égalité le plus tard dans la ligne ; un écart déjà posé passe après les autres.
 */
export function whatIfs(line: string, v: Variant, all: Variant[], ids: string[], games: string[][], asked: Record<string, number> = {}): WhatIf[] {
  const me = v.lines.find(l => l.line === line), A = me && playable(me); if (!me || !A) return [];
  const others = new Set(all.filter(o => o !== v).flatMap(o => o.lines.flatMap(l => l.ids))), own = A.path.findIndex(c => !others.has(c.id)), from = Math.max(DEEP, own);
  const G = new Map<string, { at: number; w: number; best: number; line: string }>();
  if (own >= 0) for (const s of v.lines) { if (s === me) continue; let k = 0; while (k < A.path.length && s.ids[k] === A.path[k].id) k++;
    if (k < from || k >= A.path.length || k >= s.ids.length) continue;
    const w = s.rare ? 0 : weightOf(ids, s.line), g = G.get(s.ids[k]); if (!g) G.set(s.ids[k], { at: k - 1, w, best: w, line: s.line }); else { g.w += w; if (w > g.best) { g.best = w; g.line = s.line; } } }
  const mine = weightOf(ids, line), out = [...G.entries()].flatMap(([id, g]) => { const s = v.lines.find(l => l.line === g.line)!, B = playable(s), k = g.at + 1, o = B?.opp[k]; if (!B || !o || o.uci === A.opp[k]?.uci || !B.path[k]?.idea) return [];
    const sans: string[] = []; for (let i = 0; i <= g.at; i++) { if (A.opp[i]) sans.push(A.opp[i]!.san); sans.push(A.path[i].san); }
    const key = bag([...sans, o.san]), n = sans.length + 1, met = games.filter(x => x.length >= n && bag(x.slice(0, n)) === key).length;
    return [{ at: g.at, uci: o.uci, san: o.san, f: o.f, card: B.path[k], met, line: s.line, rest: B.path.slice(k + 1, k + 5).map((card, i) => ({ card, via: B.opp[k + 1 + i]! })), score: g.at / A.path.length + g.w / (g.w + mine + 1e-9) + Math.min(met, 6) / 4, id }]; });
  return out.sort((a, b) => (asked[a.id] ?? 0) - (asked[b.id] ?? 0) || b.score - a.score).map(({ score, id, ...w }) => { void score; void id; return w; });
}

/** Une partie, pour y chercher une position : ses coups et sa date en secondes. */
export interface Seen { sans: string[]; t: number }
/**
 * Les positions où reconnaître une idée. La réponse est celle du cours ; `mine` dit ce que tu y as joué en partie, la dernière fois
 * que tu y as joué autre chose (« 7.Bxf7+, le 24 déc. »).
 */
export function essaysOf(v: Variant, all: Variant[], games: Seen[]): WhatIf[] {
  if (!v.idea) return [];
  const cards = new Map<string, TrunkCard>(); for (const x of [v, ...all]) for (const l of x.lines) for (const c of playable(l)?.path ?? []) { const k = fenKey(c.fen); if (!cards.has(k)) cards.set(k, c); }
  return v.idea.essais.flatMap(e => { const g = new Chess(), sans = e.m.split(' '); let last: ReturnType<typeof tryMove> = null; for (const m of sans) { last = tryMove(g, m); if (!last) return []; }
    const card = cards.get(fenKey(g.fen())); if (!card || !last) return [];
    const key = bag(sans), n = sans.length, here = games.filter(x => x.sans.length > n && bag(x.sans.slice(0, n)) === key), bare = (s: string) => s.replace(/[+#]/g, '');
    const off = here.filter(x => bare(x.sans[n]) !== bare(card.san)).sort((a, b) => b.t - a.t)[0];
    return [{ at: 0, uci: uciOf(last), san: last.san, f: 0, card, met: here.length, sans, non: e.non,
      ...(off ? { mine: `${Math.floor(n / 2) + 1}.${off.sans[n]}, le ${new Date(off.t * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` } : {}) }]; });
}
