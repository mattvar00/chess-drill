/**
 * Le suivi des leçons : dans une partie, la situation de chaque idée s'est-elle présentée, et ai-je refait l'erreur ?
 * Une règle se lit sur l'échiquier. `si` : des pièces sur leurs cases (majuscule : Blancs ; `|` ou, `!` pas, `P@c` un pion sur la colonne c).
 * `bad` : le geste à éviter ; `good` : le bon ; `perd` : le pion qui tombe. Rien de tout cela : `d` décide (`ko` : le bon coup n'est jamais venu).
 */
import { Chess, tryMove } from './chess';
import type { Game } from './types';

export interface Rule { si: string; /** Du coup … au coup … */ n?: [number, number]; bad?: string; good?: string; /** `bad` ne compte que s'il coûte 4 points de chances ou plus. */ cout?: 1; /** N'importe lequel de mes coups, s'il coûte, compte. */ tout?: 1; perd?: string; /** Le bon coup doit venir dans mes … premiers coups de la situation. */ dans?: number; d?: 'ok' | 'ko' }
export type Verdict = 'ok' | 'ko';
const COST = 4;
/** Les pièces d'une position : « Pe4 », « nf6 »… */
const pieces = (fen: string): Set<string> => { const s = new Set<string>(); fen.split(' ')[0].split('/').forEach((r, y) => { let x = 0; for (const c of r) { if (c > '0' && c < '9') x += +c; else { const f = 'abcdefgh'[x++]; s.add(c + f + (8 - y)); if (c === 'P' || c === 'p') s.add(`${c}@${f}`); } } }); return s; };
const holds = (si: string, P: Set<string>) => si.split(' ').every(t => t.split('|').some(a => a[0] === '!' ? !P.has(a.slice(1)) : P.has(a)));
/** Un coup tel qu'il s'écrit, et réduit à la pièce et sa case d'arrivée. */
const names = (san: string) => { const s = san.replace(/[+#]/g, ''), m = /^([NBRQK]?)[a-h]?[1-8]?x?([a-h][1-8])/.exec(s); return m ? [s, m[1] + m[2]] : [s]; };
const among = (list: string | undefined, san: string) => !!list && names(san).some(x => list.split(' ').includes(x));

/** Ce que la partie dit de cette idée, ou rien si la situation ne s'est pas présentée. `my` : mes chances avant chaque demi-coup. */
export function verdict(rules: Rule[], sans: string[], white: boolean, my: number[] | null): { v: Verdict; ply: number } | null {
  const g = new Chess(); let open: { v: Verdict; ply: number } | null = null; const seen = rules.map(() => 0), from: (number | null)[] = rules.map(() => null);
  const last = Math.max(...rules.map(r => r.n?.[1] ?? 14)) * 2 + 10;
  for (let i = 0; i < sans.length && i < last; i++) {
    const mine = (i % 2 === 0) === white, no = Math.floor(i / 2) + 1, san = sans[i], P = mine ? pieces(g.fen()) : null, cost = my && my.length > i + 1 ? my[i] - my[i + 1] : 0;
    for (let k = 0; k < rules.length; k++) { const r = rules[k], [lo, hi] = r.n ?? [1, 14];
      if (r.perd && from[k] != null) { if (!mine && san.includes('x' + r.perd) && (!my || my[from[k]!] - (my[i + 1] ?? 0) >= COST)) return { v: 'ko', ply: from[k]! }; if (i - from[k]! > 8) from[k] = null; }
      if (!mine || no < lo || no > hi || !holds(r.si, P!)) continue;
      seen[k]++; if (r.perd) from[k] ??= i;
      if (among(r.good, san)) return { v: r.dans && seen[k] > r.dans ? 'ko' : 'ok', ply: i };
      if (r.tout ? cost >= COST : among(r.bad, san) && (!r.cout || cost >= COST)) return { v: 'ko', ply: i };
      if (r.cout && among(r.bad, san)) return { v: 'ok', ply: i };
      if (r.d && !open) open = { v: r.d, ply: i };
    }
    if (!tryMove(g, san)) break;
  }
  return open;
}
/** Combien de fois de suite il faut réussir pour y croire : moins d'une chance sur vingt que ce soit un hasard, vu mon taux d'erreur d'avant. */
export const needed = (rate: number) => Math.max(3, Math.ceil(Math.log(.05) / Math.log(1 - Math.min(.95, Math.max(.05, rate)))));
/** L'état d'une idée : ses cinq dernières fois, et si elle est acquise. `past` : avant la leçon (« o » réussi, « k » refait) ; seules les fois d'après, `fresh`, peuvent la rendre acquise. */
export function state(past: string, fresh: Verdict[]): { last: Verdict[]; streak: number; done: boolean; /** Combien de fois de suite il faut réussir en tout. */ need: number } {
  let streak = 0; while (streak < fresh.length && fresh[fresh.length - 1 - streak] === 'ok') streak++;
  const rate = past.length ? [...past].filter(c => c === 'k').length / past.length : 1;
  return { last: [...[...past].map((c): Verdict => c === 'k' ? 'ko' : 'ok'), ...fresh].slice(-5), streak, done: streak >= needed(rate), need: needed(rate) };
}
export const myWpOf = (g: Game) => g.wp?.length ? g.wp.map(w => (g.color === 'w' ? w : 100 - w)) : null;
