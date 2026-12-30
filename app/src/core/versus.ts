/**
 * La carte joueur : toi contre tes adversaires, dans les mêmes parties. Ils ont ton Elo : l'écart se lit donc sans barème inventé.
 * Tout vient de la courbe des chances, qui note les coups des deux camps. Trois phases (ouverture, milieu, finale) et trois
 * situations (punir, défendre, conclure).
 */
import { phaseAt } from './phase';
import type { Game } from './types';

export type VsKey = 'ouverture' | 'milieu' | 'finale' | 'conclure' | 'defendre' | 'punir';
/** Dans l'ordre du radar, depuis le haut et dans le sens des aiguilles d'une montre. */
export const VS_AXES: [VsKey, string][] = [['ouverture', 'Ouverture'], ['milieu', 'Milieu'], ['finale', 'Finale'], ['conclure', 'Conclure'], ['defendre', 'Défendre'], ['punir', 'Punir']];
/** Fin de l'ouverture (12 coups), et les bornes des situations, en % de chances. */
const OUT = 24, WINNING = 75, DEF: [number, number] = [20, 45], HIS_ERROR = 15, GIVEN_BACK = 10;
/** Il faut au moins ce nombre de parties où la situation s'est présentée, pour toi et pour eux. */
export const VS_MIN = 20, VS_LAST = 200;

type Tally = [number, number];   // ce qui est perdu ou raté, et sur combien de coups ou de cas
/** Les chances d'un camp avant chaque coup, et ce que coûte chacun de ses coups. `mine` : toi, sinon l'adversaire. */
function side(g: Game, mine: boolean) {
  const white = (g.color === 'w') === mine, w = g.wp!.map(x => (white ? x : 100 - x));
  const each = (f: (i: number, loss: number) => void, own = true) => { for (let i = white === own ? 0 : 1; i + 1 < w.length; i += 2) f(i, own ? Math.max(0, w[i] - w[i + 1]) : Math.max(0, w[i + 1] - w[i])); };
  const lost = (keep: (i: number) => boolean): Tally => { const t: Tally = [0, 0]; each((i, l) => { if (keep(i)) { t[0] += l; t[1]++; } }); return t; };
  return { w, each, lost };
}
const TALLY: Record<VsKey, (g: Game, mine: boolean) => Tally> = {
  ouverture: (g, m) => side(g, m).lost(i => i < OUT),
  milieu: (g, m) => side(g, m).lost(i => i >= OUT && phaseAt(i, g.st?.ph) !== 'fin'),
  finale: (g, m) => side(g, m).lost(i => i >= OUT && phaseAt(i, g.st?.ph) === 'fin'),
  defendre: (g, m) => { const s = side(g, m); return s.lost(i => i >= OUT && s.w[i] >= DEF[0] && s.w[i] <= DEF[1]); },
  punir: (g, m) => { const s = side(g, m), t: Tally = [0, 0]; s.each((i, l) => { if (l >= HIS_ERROR && i + 2 < s.w.length) { t[1]++; if (s.w[i + 1] - s.w[i + 2] >= GIVEN_BACK) t[0]++; } }, false); return t; },
  conclure: (g, m) => { const s = side(g, m); return s.w.some(x => x >= WINNING) ? [g.res === (m ? 'W' : 'L') ? 0 : 1, 1] : [0, 0]; },
};

export type Verdict = 'mieux' | 'plutot' | 'pareil' | 'surveiller' | 'moins';
export interface Versus {
  /** Ce qui est perdu ou raté par coup ou par cas : toi, eux. Plus petit, c'est mieux. */
  me: number; op: number;
  /** L'écart (positif : tu es meilleur), réduit d'autant plus qu'il peut venir du hasard. C'est lui qu'on dessine. */
  edge: number;
  /** L'écart divisé par son erreur : à partir de 2, il ne vient sans doute pas du hasard. */
  t: number; verdict: Verdict; games: number;
}
const verdictOf = (t: number): Verdict => t >= 2 ? 'mieux' : t >= 1.3 ? 'plutot' : t > -1.3 ? 'pareil' : t > -2 ? 'surveiller' : 'moins';

/** Un axe sur des parties, ou null s'il n'y a pas assez de cas. L'erreur se calcule partie par partie : les coups d'une même partie vont ensemble. */
export function versus(key: VsKey, games: Game[]): Versus | null {
  const rows = games.filter(g => g.wp && g.wp.length > 10).map(g => [TALLY[key](g, true), TALLY[key](g, false)] as const);
  const sum = [0, 1].map(k => rows.reduce<Tally>((a, r) => [a[0] + r[k][0], a[1] + r[k][1]], [0, 0]));
  const seen = [0, 1].map(k => rows.filter(r => r[k][1]).length);
  if (Math.min(...seen) < VS_MIN || !sum[0][0] || !sum[1][0]) return null;
  const me = sum[0][0] / sum[0][1], op = sum[1][0] / sum[1][1], d = Math.log(op / me);
  const err = Math.sqrt(rows.reduce((a, r) => a + ((r[0][0] - me * r[0][1]) / sum[0][0] - (r[1][0] - op * r[1][1]) / sum[1][0]) ** 2, 0)), t = err ? d / err : 0;
  return { me, op, edge: d * Math.max(0, 1 - 1 / Math.max(1e-9, t * t)), t, verdict: verdictOf(t), games: seen[0] };
}
/** Les six axes sur tes dernières rapides, avec la même mesure sur celles d'avant. */
export function versusCard(games: Game[], last = VS_LAST): { key: VsKey; label: string; now: Versus | null; before: Versus | null }[] {
  const now = games.slice(-last), old = games.slice(0, -last);
  return VS_AXES.map(([key, label]) => ({ key, label, now: versus(key, now), before: old.length >= 100 ? versus(key, old) : null }));
}
/**
 * Ma place parmi eux : sur 100 joueurs de mon Elo, combien font moins bien que moi dans une partie (à égalité, une moitié). 50 : comme eux.
 * Chaque adversaire compte pour une partie ; les miennes sont comparées à toutes les leurs.
 */
export function centile(key: VsKey, games: Game[]): number | null {
  const r = [true, false].map(m => games.filter(g => g.wp && g.wp.length > 10).map(g => TALLY[key](g, m)).filter(t => t[1]).map(t => t[0] / t[1])); if (Math.min(r[0].length, r[1].length) < VS_MIN) return null;
  const op = r[1].sort((a, b) => a - b), below = (v: number, eq: boolean) => { let lo = 0, hi = op.length; while (lo < hi) { const k = (lo + hi) >> 1; if (op[k] < v || (eq && op[k] === v)) lo = k + 1; else hi = k; } return lo; };
  return Math.round(100 * r[0].reduce((n, v) => n + (op.length - below(v, true)) + (below(v, true) - below(v, false)) / 2, 0) / (r[0].length * op.length));
}
/** L'axe à ouvrir d'abord : le plus sûrement en dessous de tes adversaires. */
export const weakest = (card: { key: VsKey; now: Versus | null }[]): VsKey => [...card].filter(c => c.now).sort((a, b) => a.now!.t - b.now!.t)[0]?.key ?? 'ouverture';
