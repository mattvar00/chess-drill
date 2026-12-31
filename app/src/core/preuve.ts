/**
 * Est-ce que le Némésis marche ? Une copie figée de moi (31 décembre 2026) dit, dans chacune de mes nouvelles rapides, où elle s'attend à un mauvais
 * réflexe (nemesis/preuve.py, chaque nuit). On compare ce qu'elle attendait et ce que j'ai joué. Sûr seulement quand le hasard ne suffit plus.
 * Contrôle : les réflexes des ouvertures travaillées contre le Némésis, et tous les autres. Logique pure.
 */
/** Une partie : son identifiant, sa date, et ses réflexes [demi-coup, probabilité donnée par la copie, 1 si je l'ai joué, le coup]. */
export type Jeu = [string, string, [number, number, number, string][]];
/** Le départ : les parties que la copie n'avait pas vues, ouverture et milieu de partie à part (elle ne s'y trompe pas autant). `n` réflexes, `e` attendus, `k` joués, `v` leur hasard. */
export interface Bloc { n: number; e: number; k: number; v: number }
export interface Depart { games: number; tot: Bloc; fin: Bloc }
/** Où finit l'ouverture, en demi-coups : une partie du Némésis ne va jamais plus loin (LONGEST, app/bot.ts). */
export const OUVERTURE = 46;
export interface Part { games: number; n: number; k: number; /** Ce que j'aurais joué si rien n'avait changé. */ e: number; /** Combien j'en joue sur 100, à difficulté égale avec décembre. */ sur100: number; /** Joués ÷ attendus. */ r: number; /** L'erreur sur ce rapport, celle du départ comprise. */ s: number }
export interface Preuve { verdict: 'tot' | 'oui' | 'peut' | 'non' | 'pire'; avant: number; all: Part; fait: Part | null; reste: Part | null; /** Le travail du Némésis fait plus que mes progrès en général. */ grace: boolean; need: number }
/** On regarde chaque jour : le seuil est plus haut que pour un seul coup d'œil (simulé, voir nemesis/README.md). */
/** Une copie vieillit : après un mois elle me devine moins bien, même sans progrès de ma part. Mesuré : 11 % de réflexes en moins. Une baisse ne compte qu'au-delà. */
const AGE = .11, SEUR = 2.6, PEUT = 1.6, ASSEZ = 40, cap = (p: number) => Math.min(.97, p);

const rate = (B: Depart) => (B.tot.k + B.fin.k) / (B.tot.n + B.fin.n);
export function tally(R: { p: number; hit: number; g: string; ply: number }[], B: Depart): Part {
  let e = 0, v = 0, k = 0; const E = { tot: 0, fin: 0 }; for (const x of R) { const w = x.ply < OUVERTURE ? 'tot' : 'fin', q = cap(x.p * B[w].k / B[w].e); E[w] += q; e += q; v += q * (1 - q); k += x.hit; }
  // le départ aussi est mesuré : son incertitude compte
  const r = e ? k / e : 1, c = (['tot', 'fin'] as const).reduce((a, w) => a + (r * E[w]) ** 2 * B[w].v / B[w].k ** 2, 0); return { games: new Set(R.map(x => x.g)).size, n: R.length, k, e, r, sur100: Math.min(100, 100 * r * rate(B)), s: e ? Math.sqrt(v + c) / e : 1 };
}
/** Combien de parties pour voir baisser les réflexes de trois sur dix, au rythme où ils arrivent. */
export function needed(B: Depart): number { const k = B.tot.k + B.fin.k, v = B.tot.v + B.fin.v, e = k / B.games; for (let n = 20; n < 1000; n += 10) if ((.3 - AGE) * n * e / Math.sqrt(n * v / B.games + n * e * n * e * v / (k * k)) >= SEUR) return n; return 1000; }
/** `worked` : cette partie, à ce demi-coup, est-elle dans ce que j'ai travaillé contre lui avant de la jouer ? */
export function judge(B: Depart, G: Jeu[], worked: (id: string, date: string, ply: number) => boolean): Preuve {
  const R = G.flatMap(([g, d, L]) => L.map(([ply, p, hit]) => ({ g, p, hit, ply, w: worked(g, d, ply) }))), all = { ...tally(R, B), games: G.length }, z = (1 - AGE - all.r) / all.s, up = (all.r - 1) / all.s, need = needed(B);
  const a = tally(R.filter(x => x.w), B), b = tally(R.filter(x => !x.w), B), two = a.n >= ASSEZ && b.n >= ASSEZ;
  const verdict = z >= SEUR && all.n >= ASSEZ ? 'oui' : up >= SEUR && all.n >= ASSEZ ? 'pire' : G.length < need ? 'tot' : z >= PEUT ? 'peut' : 'non';
  return { verdict, avant: 100 * rate(B), all, fait: two ? a : null, reste: two ? b : null, grace: two && (b.r - a.r) / Math.hypot(a.s, b.s) >= SEUR, need };
}
