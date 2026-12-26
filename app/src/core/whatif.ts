/**
 * « Et s'il joue autre chose ? » : les coups qu'on joue vraiment à la place de celui de la ligne, dans la même ouverture,
 * et auxquels le cours répond. La fréquence vient des parties de ton niveau, le compte de tes propres parties.
 */
import { edgesOf, cardById, type TrunkCard, type Via } from './trunk';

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
}
/** Sous cette part, et jamais vu dans tes parties, un coup est une curiosité. */
const RARE = 5;
/** Une position reconnue sans rejouer la partie : les mêmes coups blancs et les mêmes coups noirs, dans n'importe quel ordre. */
const bag = (sans: string[]): string => { const m = sans.map(s => s.replace(/[+#]/g, '')); return [m.filter((_, i) => i % 2 === 0).sort().join(' '), m.filter((_, i) => i % 2).sort().join(' ')].join('|'); };

/**
 * Les écarts possibles d'une ligne, du plus utile au moins utile. Un écart déjà posé passe après ceux qui ne l'ont jamais été ;
 * à égalité, on préfère tard dans la ligne, souvent joué, déjà rencontré, et une réponse différente de celle de la ligne.
 */
export function whatIfs(path: TrunkCard[], opp: (Via | undefined)[], ids: string[], games: string[][], asked: Record<string, number> = {}): WhatIf[] {
  const out: (WhatIf & { score: number })[] = [], sans: string[] = [], seen = new Set(path.map(c => c.id));
  path.forEach((c, at) => {
    if (opp[at]) sans.push(opp[at]!.san); sans.push(c.san);
    const next = path[at + 1], known = cardById(c.id); if (!next || !known) return;
    for (const e of edgesOf(known)) {
      if (seen.has(e.to.id) || !ids.includes(e.to.sys) || !e.to.idea || out.some(x => x.card.id === e.to.id)) continue;
      const key = bag([...sans, e.san]), n = sans.length + 1, met = games.filter(g => g.length >= n && bag(g.slice(0, n)) === key).length;
      if (e.f < RARE && !met) continue;
      out.push({ at, uci: e.uci, san: e.san, f: e.f, weak: e.via?.q === 'weak', card: e.to, met, score: at / path.length + e.f / 100 + Math.min(met, 6) / 4 - (e.to.uci === next.uci ? 0.8 : 0) });
    }
  });
  return out.sort((a, b) => (asked[a.card.id] ?? 0) - (asked[b.card.id] ?? 0) || b.score - a.score);
}
