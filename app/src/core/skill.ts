/**
 * Ton niveau face à tes adversaires, situation par situation.
 * Maia (un réseau qui prédit le coup d'un humain d'un classement donné) note chaque coup de la partie à cinq niveaux, chaque nuit :
 * `mp` garde, pour chaque demi-coup, à quel point le coup joué est probable à 1100, 1500, 1900, 2300 et 2700.
 * En additionnant sur beaucoup de coups, on trouve le niveau auquel un joueur « ressemble » le plus. Seul l'écart entre toi et tes
 * adversaires compte (ils ont ton classement, et jouent les mêmes positions) : positif, tu joues là comme un joueur mieux classé qu'eux.
 * Les gaffes vues par Stockfish (10 points de chances perdus ou plus) recoupent la mesure.
 */
import { replay } from './analysis';
import type { BranchRef } from './book';
import { phaseBounds } from './phase';
import type { Game } from './types';

export const MAIA_ELOS = [1100, 1500, 1900, 2300, 2700];
const K = MAIA_ELOS.length;
/** Écriture compacte d'une probabilité : dixièmes de −ln p, de 0 (certain) à 99 (jamais joué). */
export const packP = (p: number) => Math.max(0, Math.min(99, Math.round(-10 * Math.log(Math.max(p, 1e-5)))));

export interface SkillRow { id: string; label: string; group: 'phase' | 'ouverture' | 'situation'; n: number; gap: number; lo: number; hi: number; sure: boolean; bigMe: number; bigOp: number }
interface Sum { n: number; lp: number[]; nl: number; big: number }
const zero = (): Sum => ({ n: 0, lp: new Array(K).fill(0), nl: 0, big: 0 });

/** Niveau le plus vraisemblable : sommet de la parabole ajustée sur la vraisemblance moyenne aux cinq niveaux. */
export function likelyElo(L: number[]): number {
  const x = MAIA_ELOS.map(e => (e - 1900) / 400); let s1 = 0, s2 = 0, s3 = 0, s4 = 0, t0 = 0, t1 = 0, t2 = 0;
  x.forEach((v, i) => { s1 += v; s2 += v * v; s3 += v ** 3; s4 += v ** 4; t0 += L[i]; t1 += L[i] * v; t2 += L[i] * v * v; });
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const A = [[K, s1, s2], [s1, s2, s3], [s2, s3, s4]], D = det(A), put = (c: number) => A.map((row, i) => row.map((z, j) => (j === c ? [t0, t1, t2][i] : z)));
  const b = det(put(1)) / D, c = det(put(2)) / D;
  return Math.max(700, Math.min(3100, 1900 + 400 * (c < 0 ? -b / (2 * c) : L[K - 1] > L[0] ? 3 : -3)));
}

const boundsMemo = new WeakMap<Game, [number | null, number | null]>();
function bounds(g: Game): [number | null, number | null] {
  if (g.st?.ph) return g.st.ph;
  let b = boundsMemo.get(g); if (!b) { try { b = phaseBounds(replay(g.sans).fens); } catch { b = [null, null]; } boundsMemo.set(g, b); }
  return b;
}
const SIT: [string, string, (w: number) => boolean][] = [['sit:gagne', 'En position gagnante', w => w >= 75], ['sit:egal', 'En position égale', w => w > 40 && w < 60], ['sit:dur', 'En position difficile', w => w > 25 && w <= 40]];

/** Les catégories d'un coup : sa phase, la famille d'ouverture de la partie une fois l'ouverture finie, la situation de celui qui joue. */
function catsOf(g: Game, ply: number, mover: number, fam: string | null, mid: number | null, end: number | null): string[] {
  const inBook = g.a && g.a.status !== 'nobook' && ply < g.a.depth, after = mid != null && ply >= mid;
  const out = [inBook ? 'ph:cours' : !after ? 'ph:hors' : end != null && ply >= end ? 'ph:finale' : 'ph:milieu'];
  if (after && fam) out.push('fam:' + fam);
  if (after) for (const [id, , test] of SIT) if (test(mover)) out.push(id);
  return out;
}

/**
 * Le profil : une ligne par situation où il y a assez de coups des deux côtés. `sure` : l'écart ne change pas de signe quand on
 * retire au sort des parties (fourchette à 90 %, 200 tirages). `rnd` : pour des tirages reproductibles.
 */
export function skillProfile(games: Game[], branches: Record<string, BranchRef>, minMoves = 300, rnd: () => number = seeded(7)): SkillRow[] {
  const labels: Record<string, string> = { 'ph:cours': 'Les coups de tes cours', 'ph:hors': 'Ouverture, sorti du cours', 'ph:milieu': 'Milieu de jeu', 'ph:finale': 'Finale' };
  for (const [id, l] of SIT) labels[id] = l;
  const per: Map<string, Sum>[] = [];   // par partie : catégorie|camp → sommes
  for (const g of games) {
    if (!g.mp || !g.wp || g.mp.length < K * 10) continue;
    const ref = g.a?.branches?.[0] ? branches[g.a.branches[0]] : null, fam = ref ? ref.bloc.id : null, [mid, end] = bounds(g);
    if (ref) labels['fam:' + ref.bloc.id] = `Avec les ${ref.bloc.side === 'w' ? 'Blancs' : 'Noirs'} ${ref.bloc.titre.charAt(0).toLowerCase()}${ref.bloc.titre.slice(1)}`;
    const m = new Map<string, Sum>(), n = Math.min(g.sans.length, Math.floor(g.mp.length / K), g.wp.length - 1);
    for (let i = 0; i < n; i++) {
      const mine = (i % 2 === 0) === (g.color === 'w'), white = i % 2 === 0, w0 = g.wp[i], w1 = g.wp[i + 1];
      const mover = white ? w0 : 100 - w0, loss = Math.max(0, white ? w0 - w1 : w1 - w0);
      for (const c of catsOf(g, i, mover, fam, mid, end)) {
        const k = c + (mine ? '|me' : '|op'), s = m.get(k) ?? m.set(k, zero()).get(k)!;
        s.n++; for (let e = 0; e < K; e++) s.lp[e] -= g.mp[i * K + e] / 10; s.nl++; if (loss >= 10) s.big++;
      }
    }
    per.push(m);
  }
  // tirages au sort des parties : les mêmes pour toutes les lignes, calculés sur des sommes déjà faites par partie
  const N = per.length, draws: Uint16Array[] = []; for (let t = 0; t < 200; t++) { const d = new Uint16Array(N); for (let i = 0; i < N; i++) d[i] = Math.floor(rnd() * N); draws.push(d); }
  const col = (key: string) => per.map(m => m.get(key) ?? null);
  const total = (c: (Sum | null)[], pick?: Uint16Array) => { const t = zero(); for (let i = 0; i < N; i++) { const s = c[pick ? pick[i] : i]; if (!s) continue; t.n += s.n; t.nl += s.nl; t.big += s.big; for (let e = 0; e < K; e++) t.lp[e] += s.lp[e]; } return t; };
  const gapOf = (a: Sum, b: Sum) => (a.n && b.n ? likelyElo(a.lp.map(v => v / a.n)) - likelyElo(b.lp.map(v => v / b.n)) : 0);
  const rows: SkillRow[] = [];
  for (const id of Object.keys(labels)) {
    const me = col(id + '|me'), op = col(id + '|op'), a = total(me), b = total(op); if (a.n < minMoves || b.n < minMoves) continue;
    const bs = draws.map(d => gapOf(total(me, d), total(op, d))).sort((x, y) => x - y), lo = Math.round(bs[10]), hi = Math.round(bs[189]);
    rows.push({ id, label: labels[id], group: id.startsWith('ph:') ? 'phase' : id.startsWith('fam:') ? 'ouverture' : 'situation', n: a.n, gap: Math.round(gapOf(a, b)), lo, hi, sure: lo > 0 || hi < 0,
      bigMe: Math.round(1000 * a.big / a.nl) / 10, bigOp: Math.round(1000 * b.big / b.nl) / 10 });
  }
  return rows;
}
/** Nombre de parties qui portent la mesure de Maia. */
export const skillGames = (games: Game[]) => games.filter(g => g.mp && g.wp && g.mp.length >= K * 10).length;
function seeded(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
