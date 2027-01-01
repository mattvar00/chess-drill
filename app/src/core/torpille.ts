/**
 * La torpille : ce que le bot joue pour me mettre en difficulté. Dans la théorie, les lignes de mon cours où l'adversaire ne se trompe pas,
 * les plus longues et les plus exigeantes (peu de coups tiennent). Hors théorie, parmi ses bons coups, celui où un joueur de mon niveau
 * se trompe le plus : Maia dit ce qu'il jouerait, le moteur dit ce que ça lui coûte. Logique pure.
 */
import { Chess, fenKey, tryMove } from './chess';
import data from '../data/critiques.json';
import type { Color } from './types';

/** Une partie contre le bot : l'ouverture, la ligne, mes chances à la fin, les coups repris, et le bon coup que je n'ai pas trouvé avec sa raison. */
export interface BotRec { t: number; key: string; line: string; w: number; redo: number; note?: string; /** Les pièges du Némésis rencontrés, et si j'y suis tombé ; combien de mes coups il avait prévus, sur combien. */ met?: [string, boolean][]; /** Les réflexes de cette partie, devenus des pièges. */ learnt?: import('./nemesis').Trap[]; guess?: [number, number]; /** Les coups joués avec un conseil. */ help?: number; /** Mes idées croisées (core/idees.ts). */ idees?: import('./idees').Croise[]; /** La partie, pour mesurer : mon camp, ses coups après reprise, et mes erreurs au premier essai. */ side?: Color; sans?: string; miss?: [number, string][] }
/** Une ligne critique : `hard` compte mes coups où presque rien d'autre ne tient, `moves` mes coups en tout, `ply` sa longueur en demi-coups. */
export interface Target { id: string; hard: number; moves: number; ply: number }
export interface Family { key: string; name: string; sys: string[]; side: Color; games: number; /** Mes chances après 12 coups dans mes vraies parties. */ exit: number | null }

const DAY = 864e5, score = (t: Target) => t.hard + t.moves / 2;
/** Les lignes critiques de chaque cours, la plus exigeante d'abord. Relire les cours prend plusieurs secondes sur un téléphone : c'est fait d'avance (scripts/critiques.ts). */
const LINES = data as unknown as Record<string, [string, number, number, number][]>;
export const criticals = (sys: string[]): Target[] => sys.flatMap(s => LINES[s] ?? []).map(([id, hard, moves, ply]) => ({ id, hard, moves, ply })).sort((a, b) => score(b) - score(a));
/** Tenue il y a peu, une ligne passe derrière ; ratée, elle revient vite. */
const rest = (r: BotRec | undefined, now: number) => { if (!r) return 1; const d = (now - r.t) / DAY; return r.w >= 45 && !r.redo ? Math.min(1, .1 + d / 21) : r.w >= 45 ? Math.min(1, .35 + d / 10) : Math.min(1, .7 + d / 3); };
const latest = (recs: BotRec[], ok: (r: BotRec) => boolean) => recs.filter(ok).sort((a, b) => b.t - a.t)[0];
/** Le programme d'une session : des ouvertures que je joue vraiment, surtout celles où je souffre, chacune par sa ligne la plus dure du moment. */
export function program(fams: Family[], recs: BotRec[] = [], n = 3, now = Date.now()): { fam: Family; target: Target }[] {
  return fams.filter(f => f.games >= 3).flatMap(fam => {
    const T = criticals(fam.sys).map(target => ({ target, s: score(target) * rest(latest(recs, r => r.line === target.id), now) })).sort((a, b) => b.s - a.s)[0]; if (!T) return [];
    const weak = fam.exit == null ? 1 : Math.max(.5, Math.min(2, 1 + (52 - fam.exit) / 12)), again = latest(recs, r => r.key === fam.key);
    return [{ fam, target: T.target, s: T.s * Math.sqrt(fam.games) * weak * (again ? Math.min(1, .3 + (now - again.t) / DAY / 3) : 1) }];
  }).sort((a, b) => b.s - a.s).slice(0, n).map(({ fam, target }) => ({ fam, target }));
}
export const lastNote = (recs: BotRec[], key: string): string => latest(recs, r => r.key === key && !!r.note)?.note ?? '';

/** Les coups du bot le long d'une ligne : position → son coup (san). Par position et pas par ordre des coups : une transposition reste dans la ligne. */
export function route(sans: string[], side: Color): Map<string, string> {
  const m = new Map<string, string>(), c = new Chess(); for (const s of sans) { if (c.turn() !== side) m.set(fenKey(c.fen()), s); if (!tryMove(c, s)) break; } return m;
}
/**
 * À quel point une position est un piège pour un joueur de mon niveau. `human` : ce qu'il jouerait (Maia), `lines` : les meilleurs coups et ce
 * qu'ils valent pour lui (chances sur 100). Un coup hors de la liste vaut au plus le dernier. `loss` : ce qu'il perd en moyenne ; `find` : la
 * part de ceux qui trouvent un bon coup (moins de 5 points perdus).
 */
export function trap(human: { uci: string; p: number }[], lines: { uci: string; w: number }[]): { loss: number; find: number } {
  if (!lines.length || !human.length) return { loss: 0, find: 1 };
  const best = Math.max(...lines.map(l => l.w)), low = Math.min(...lines.map(l => l.w)), W = new Map(lines.map(l => [l.uci, l.w])), tot = human.reduce((a, h) => a + h.p, 0) || 1;
  let loss = 0, find = 0; for (const h of human) { const d = best - (W.get(h.uci) ?? low); loss += h.p * d; if (d < 5) find += h.p; }
  return { loss: loss / tot, find: find / tot };
}
