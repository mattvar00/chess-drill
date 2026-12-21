/**
 * Tes parties révisent tes lignes. Chaque fois qu'une de tes parties passe par une position du cours, ton coup compte :
 * le coup du cours vaut une révision réussie ce jour-là, un coup que le moteur juge moins bon fait revenir la position.
 * Rien n'est écrit dans ta progression : l'état d'une position se recalcule à partir de ce que tu as fait dans l'app
 * et de tes parties d'après. Retirer ce fichier rend la progression telle qu'elle était.
 */
import type { Color, PosState } from './types';
import { Chess } from './chess';
import { posDue, schedulePos } from './schedule';
import { cardById, indexedCourse } from './trunk';

/** Une position du cours rencontrée en partie. `ok` : tu as joué le coup du cours (`want`). */
export interface Meet { id: string; sys: string; ok: boolean; t: number; game: string; opp: string; ply: number; san: string; want: string }
/** Ce qu'il faut d'une partie : ses coups, ta couleur, sa date (en secondes) et, après l'analyse de la nuit, la classe de chaque coup. */
export interface PlayedGame { id: string; sans: string[]; color: Color; t: number; opp?: string; cls?: string[] }
/** Un autre coup que celui du cours ne compte comme une erreur que si l'analyse le juge moins bon. */
const WORSE = new Set(['inacc', 'mistake', 'blunder']);
const DAY = 864e5;

/**
 * Le cours rangé par suite de coups : on y suit une partie en comparant ses coups, sans la rejouer (500 parties en quelques
 * millisecondes). Une position garde le coup de la première ligne qui y passe, comme partout ailleurs dans l'app.
 * Limite assumée : une partie qui rejoint le cours par un autre ordre de coups qu'une ligne du cours n'est pas reconnue.
 */
interface Spot { id: string; sys: string; san: string }
interface Node { spot?: Spot; next: Map<string, Node> }
const bare = (san: string) => san.replace(/[+#]/g, '');
let ROOT: Record<Color, Node> | null = null;
function course(): Record<Color, Node> {
  if (ROOT) return ROOT;
  const root: Record<Color, Node> = { w: { next: new Map() }, b: { next: new Map() } }, move = new Map<string, string>();
  for (const l of indexedCourse()) { let n = root[l.side], k = 0;
    for (let ply = 0; ply < l.sans.length; ply++) { const san = bare(l.sans[ply]);
      if ((ply % 2 === 0) === (l.side === 'w')) { const id = l.ids[k++]; if (!id) break;
        if (!move.has(id)) move.set(id, san);
        n.spot ??= { id, sys: l.sys, san: move.get(id)! };
        if (move.get(id) !== san) break; }   // la ligne joue ici un autre coup que la fiche : elle s'arrête à ce qui est commun
      let c = n.next.get(san); if (!c) n.next.set(san, c = { next: new Map() }); n = c; } }
  return (ROOT = root);
}
/** Le coup joué au demi-coup `ply`, en notation de case à case. Il faut rejouer le début de la partie : on ne le fait que devant une erreur possible, pour la comparer aux coups que la fiche tolère. */
function uciAt(sans: string[], ply: number): string {
  const c = new Chess(); try { for (let i = 0; i < ply; i++) c.move(sans[i]); const m = c.move(sans[ply]); return m.from + m.to + (m.promotion ?? ''); } catch { return ''; }
}

/**
 * Les positions du cours rencontrées dans tes parties, par fiche, de la plus ancienne à la plus récente.
 * Une partie est suivie tant qu'elle reste dans le cours. Un autre coup que celui du cours ne compte ni pour ni contre
 * s'il est jugé aussi bon, toléré par la fiche, ou pas encore analysé.
 */
export function meetings(games: PlayedGame[]): Map<string, Meet[]> {
  const out = new Map<string, Meet[]>(), root = course();
  for (const g of games) { let n: Node | undefined = root[g.color];
    for (let ply = 0; n && ply < g.sans.length; ply++) { const san = bare(g.sans[ply]), s = (ply % 2 === 0) === (g.color === 'w') ? n.spot : undefined;
      if (s) { const ok = san === s.san;
        // une erreur : un autre coup, que l'analyse juge moins bon, et que la fiche ne tolère pas
        const slip = !ok && WORSE.has(g.cls?.[ply] ?? '') && !(cardById(s.id)?.ok.length && cardById(s.id)!.ok.includes(uciAt(g.sans, ply)));
        if (ok || slip) { const l = out.get(s.id), e: Meet = { id: s.id, sys: s.sys, ok, t: g.t * 1000, game: g.id, opp: g.opp ?? '', ply, san: g.sans[ply], want: s.san };
          if (l) l.push(e); else out.set(s.id, [e]); } }
      n = n.next.get(san); } }
  for (const l of out.values()) l.sort((a, b) => a.t - b.t);
  return out;
}

/**
 * L'état d'une position une fois tes parties comptées. Seules les parties jouées après ton dernier passage dans l'app comptent.
 * Une position jamais apprise le reste : tes parties ne l'apprennent pas à ta place. Un bon coup ne rallonge l'intervalle
 * que si la position était à revoir ou vue depuis plus d'un jour : dix parties le même soir valent une révision, pas dix.
 */
export function withGames(s: PosState | undefined, evs: Meet[] | undefined): PosState | undefined {
  if (!s || !s.reps || !evs) return s;
  let cur = s;
  for (const e of evs) { const last = cur.last ?? 0; if (e.t <= last) continue;
    if (!e.ok) cur = schedulePos(cur, 'fail', undefined, e.t);
    else if (posDue(cur, e.t) || e.t - last >= DAY) { cur = schedulePos(cur, 'good', undefined, e.t);
      // bien jouée en vraie partie après une erreur : elle est de nouveau sue, sans attendre un deuxième passage
      if ((cur.ivl ?? 0) < 3) cur = { ...cur, ivl: 3, due: e.t + 3 * DAY }; } }
  return cur;
}

/** L'erreur encore à reprendre sur une position : ta dernière rencontre en partie, si c'était un mauvais coup et que tu ne l'as pas rejouée depuis dans l'app. */
export function slipOf(s: PosState | undefined, evs: Meet[] | undefined): Meet | null {
  if (!s || !s.reps || !evs?.length) return null;
  const e = evs[evs.length - 1]; return !e.ok && e.t > (s.last ?? 0) ? e : null;
}
