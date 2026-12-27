/**
 * « Et s'il joue autre chose ? » : les coups qu'on joue vraiment à la place de celui de la ligne, dans la même ouverture,
 * et auxquels le cours répond. La fréquence vient des parties de ton niveau, le compte de tes propres parties.
 */
import { edgesOf, cardById, playable, type TrunkCard, type Variant, type Via } from './trunk';
import { Chess, fenKey, tryMove, uciOf } from './chess';

export interface WhatIf {
  /** Le rang, dans la ligne, de ton coup après lequel il s'écarte. */
  at: number;
  uci: string; san: string;
  /** Part des parties de ton niveau où il joue ce coup, en %. */
  f: number;
  weak: boolean;
  /** La position qui en sort, avec ta réponse du cours. */
  card: TrunkCard;
  /** Tes parties qui sont passées par là. */
  met: number;
  /** Une position à reconnaître : ses coups depuis le début (le dernier est le sien), et les coups tentants qui échouent. */
  sans?: string[]; non?: Record<string, string>; mine?: string;
}
/** Sous cette part, et jamais vu dans tes parties, un coup est une curiosité. */
const RARE = 5;
/** Une position reconnue sans rejouer la partie : les mêmes coups blancs et les mêmes coups noirs, dans n'importe quel ordre. */
const bag = (sans: string[]): string => { const m = sans.map(s => s.replace(/[+#]/g, '')); return [m.filter((_, i) => i % 2 === 0).sort().join(' '), m.filter((_, i) => i % 2).sort().join(' ')].join('|'); };

/**
 * Les écarts possibles d'une ligne, du plus utile au moins utile. Un écart déjà posé passe après ceux qui ne l'ont jamais été ;
 * `within` : les positions de la variante que tu apprends ; un écart qui en sort est une autre leçon, pas une question ici.
 * À égalité, on préfère tard dans la ligne, souvent joué, déjà rencontré, et une réponse différente de celle de la ligne.
 */
export function whatIfs(path: TrunkCard[], opp: (Via | undefined)[], ids: string[], games: string[][], asked: Record<string, number> = {}, within?: Set<string>): WhatIf[] {
  const out: (WhatIf & { score: number })[] = [], sans: string[] = [], seen = new Set(path.map(c => c.id));
  path.forEach((c, at) => {
    if (opp[at]) sans.push(opp[at]!.san); sans.push(c.san);
    const next = path[at + 1], known = cardById(c.id); if (!next || !known) return;
    for (const e of edgesOf(known)) {
      if (seen.has(e.to.id) || !ids.includes(e.to.sys) || !e.to.idea || (within && !within.has(e.to.id)) || out.some(x => x.card.id === e.to.id)) continue;
      const key = bag([...sans, e.san]), n = sans.length + 1, met = games.filter(g => g.length >= n && bag(g.slice(0, n)) === key).length;
      if (e.f < RARE && !met) continue;
      out.push({ at, uci: e.uci, san: e.san, f: e.f, weak: e.via?.q === 'weak', card: e.to, met, score: at / path.length + e.f / 100 + Math.min(met, 6) / 4 - (e.to.uci === next.uci ? 0.8 : 0) });
    }
  });
  return out.sort((a, b) => (asked[a.card.id] ?? 0) - (asked[b.card.id] ?? 0) || b.score - a.score);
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
    return [{ at: 0, uci: uciOf(last), san: last.san, f: 0, weak: false, card, met: here.length, sans, non: e.non,
      ...(off ? { mine: `${Math.floor(n / 2) + 1}.${off.sans[n]}, le ${new Date(off.t * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}` } : {}) }]; });
}
