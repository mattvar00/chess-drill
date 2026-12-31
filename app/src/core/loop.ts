/**
 * La boucle : cinq positions tirées de tes parties, choisies par l'app. Une seule file pour tout l'entraînement (l'accueil, une ouverture,
 * un axe du radar), et une seule règle de choix :
 * - à ta portée : Maia (un modèle qui joue comme un humain d'un Elo donné) dit à quel point le bon coup se trouve à chaque niveau. Une faute
 *   que même un joueur bien plus fort referait ne sert à rien aujourd'hui (mesuré en décembre 2026 : un tiers du stock) ;
 * - claire : l'app sait dire en une phrase ce que perd ton coup ou ce que gagne le bon (core/reason.ts). Sinon, elle ne la pose pas ;
 * - ce que tu as raté revient, le jour dit, puis sous une autre forme : une position de même nature dans une autre partie ;
 * - on mélange : ni deux fois la même ouverture, ni deux fois la même faute quand on peut l'éviter ; et la question change de camp : deux fois sur cinq, c'est à lui de jouer.
 */
import type { Fault } from './analysis';
import { MISSED, SET, calmKey, isCalm, maybeCalm } from './calm';
import { earlyKey, isEarly } from './early';
import { drop, ageDays, type PosStates } from './wood';
import { isClear } from './reason';
import { posDue, posPriority } from './schedule';
import type { VsKey } from './versus';

/** « À toi » : trouver mieux que ton coup. « À lui » : trouver son coup, juste après ta gaffe. « Calme » : il n'y a rien à trouver, et on ne le dit pas. */
export type Kind = 'toi' | 'lui' | 'calme';
export interface Pos { f: Fault; k: Kind }
/** Les niveaux où Maia est interrogé, du tien à bien plus fort. */
export const LEVELS = [1900, 2100, 2300, 2500, 2700];
/** À ta portée : ton niveau le trouve souvent. Ton prochain palier : 400 points plus haut on le trouve nettement plus, et 600 plus haut assez souvent. */
const OFTEN = 40, STEP = 8, RARE = 20;

/** La chance de trouver le coup à un Elo donné, entre deux niveaux mesurés. */
export function chanceAt(p: number[], elo: number): number {
  const x = Math.max(0, Math.min(LEVELS.length - 1, (elo - LEVELS[0]) / 200)), i = Math.min(LEVELS.length - 2, Math.floor(x)); return p[i] + (p[i + 1] - p[i]) * (x - i);
}
/** Cette position vaut-elle le coup à ton niveau ? Sans mesure, oui : on ne cache rien par défaut. */
export function inReach(p: number[] | undefined, elo: number): boolean {
  if (!p || p.length !== LEVELS.length) return true; const me = chanceAt(p, elo);
  return me >= OFTEN || (chanceAt(p, elo + 400) - me >= STEP && chanceAt(p, elo + 600) >= RARE);
}
export const posKey = (p: Pos) => p.k === 'lui' ? calmKey(p.f.id) : isEarly(p.f) ? earlyKey(p.f.id) : p.f.id;
/** Une vraie question : cinq bons coups ou plus, il n'y a rien à trouver. */
export const isQuestion = (f: Fault) => (f.good?.length ?? 0) <= 4;

/** Les fautes d'un axe du radar. */
export function onAxis(f: Fault, a: VsKey): boolean {
  const w = f.played.wp_before;
  switch (a) {
    case 'ouverture': return isEarly(f);
    case 'milieu': return !isEarly(f) && f.phase !== 'finale';
    case 'finale': return f.phase === 'finale';
    case 'conclure': return w >= 75;
    case 'defendre': return f.ply >= 24 && w >= 20 && w <= 45;
    case 'punir': return MISSED.has(f.theme);
  }
}
/** Là, c'est ton coup qu'on cherche, jamais le sien. */
const MINE: (VsKey | undefined)[] = ['ouverture', 'conclure', 'punir'];

export interface Ask { elo: number; axis?: VsKey; /** Seulement ton coup (une ouverture). */ mine?: boolean; /** Ce qu'on évite de répéter, pour une faute d'ouverture : son ouverture. */ group?: (f: Fault) => string | null; /** Sait-on expliquer cette faute ? */ clear?: (f: Fault) => boolean }
/** La prochaine séance. */
export function loopSet(faults: Fault[], st: PosStates, o: Ask, n = SET, now = Date.now()): Pos[] {
  const own = o.mine || MINE.includes(o.axis), all: Pos[] = [];
  for (const f of faults) { if (o.axis && !onAxis(f, o.axis)) continue;
    // une gaffe punie par un coup calme se travaille du côté de l'adversaire ; les autres, du tien
    if (!own && maybeCalm(f) && inReach(f.lr, o.elo)) all.push({ f, k: 'lui' }); else if (isQuestion(f) && inReach(f.lv, o.elo)) all.push({ f, k: 'toi' }); }
  // la même idée ailleurs : les fautes ratées ces jours-ci appellent une position jamais vue du même genre
  const kin = (p: Pos) => p.k + p.f.theme, again = new Set(all.filter(p => { const s = st[posKey(p)]; return !!s?.lapses && s.ivl === 1 && now - (s.last ?? 0) < 14 * 864e5; }).map(kin));
  const score = (p: Pos) => { const s = st[posKey(p)]; return posPriority(s, drop(p.f), ageDays(p.f, now), now) + (!s?.reps && again.has(kin(p)) ? 25 : 0); };
  const open = all.filter(p => { const s = st[posKey(p)]; return !s?.due || posDue(s, now); }), left = (open.length ? open : all).map(p => ({ p, v: score(p) })).sort((a, b) => b.v - a.v).map(x => x.p);
  const group = (p: Pos) => p.k === 'lui' ? 'lui' : (isEarly(p.f) && o.group?.(p.f)) || p.f.theme, out: Pos[] = [], games = new Set<string>();
  while (left.length && out.length < n) {
    const seen = new Map<string, number>(); for (const p of out) seen.set(group(p), (seen.get(group(p)) ?? 0) + 1);
    const cost = (p: Pos) => (seen.get(group(p)) ?? 0) + (games.has(p.f.game) ? 1 : 0), turn = !own && out.length % 2 && left.some(p => p.k === 'lui') ? 'lui' : null, from = turn ? left.filter(p => p.k === turn) : left,
      low = Math.min(...from.map(cost)), p = from.find(p => cost(p) === low)!; left.splice(left.indexOf(p), 1);
    // dire ce que menace le coup adverse demande de rejouer la position : on ne le vérifie que pour les positions choisies
    if (p.k === 'lui' && !isCalm(p.f)) { if (isQuestion(p.f) && inReach(p.f.lv, o.elo)) left.push({ f: p.f, k: 'toi' }); continue; }
    if (p.k === 'toi' && !(o.clear ?? isClear)(p.f)) continue;
    out.push(p); games.add(p.f.game);
  }
  return out;
}

/**
 * Les cinq du moment : deux positions tranquilles mêlées à trois autres. Dans une partie, rien ne prévient qu'il faut s'arrêter ; ici non plus.
 * Mesuré le 31 décembre 2026 : l'erreur qui coûte une partie est jouée en 9 secondes, deux fois sur trois sur un coup calme.
 * `n` avance d'une séance à l'autre : les tranquilles tournent, et leur place change.
 */
export function mixCalm(set: Pos[], calm: Fault[], n: number): Pos[] {
  if (set.length < 3 || calm.length < 2) return set; const at = [[0, 3], [1, 3], [2, 4], [1, 4], [0, 2]][n % 5], out = set.slice(0, SET - 2);
  at.forEach((i, k) => out.splice(i, 0, { f: calm[(n * 2 + k) % calm.length], k: 'calme' })); return out;
}
