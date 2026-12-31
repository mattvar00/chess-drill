/**
 * Le Némésis : ce qu'il sait de moi, et ce qu'il choisit de me jouer. Une copie de ma façon de jouer (Maia-3 affiné sur mes parties, dossier
 * nemesis/) dit où je me trompe ; chaque piège passe trois tests : ses coups sont bons (Stockfish), on me les joue vraiment (mes parties, Maia),
 * et c'est là que moi je me trompe. La liste est refaite chaque semaine sur mes nouvelles parties. Logique pure.
 */
import type { BotRec } from './torpille';
import type { Color } from './types';

/** Un piège : le chemin, le coup que je joue à tort (`p` : combien de fois sur 1, `p0` : la première fois qu'il a été vu), ce qu'il coûte, la punition, le bon coup. */
export interface Trap { id: string; side: Color; sans: string[]; bad: string; badU: string; p: number; p0?: number; loss: number; top: number; pv: string[]; best: string; bestU: string; good: string[]; seen: number; did: number; s: number; since?: string }
/** `v` : la date du modèle ; `games` : sur combien de mes parties il a appris ; `fixed` : les pièges d'avant où je ne tombe plus. */
export interface Nemesis { v: string; model: string; games: number; until: string; traps: Trap[]; fixed?: Trap[] }

const DAY = 864e5;
export type Status = 'open' | 'fell' | 'dodged' | 'solved';
/** Mes rencontres avec un piège, la dernière d'abord. */
const seenIn = (id: string, recs: BotRec[]) => recs.flatMap(r => { const m = r.met?.find(x => x[0] === id); return m ? [{ t: r.t, fell: m[1] }] : []; }).sort((a, b) => b.t - a.t);
/** Évité une fois, il attend ; évité deux fois de suite à deux jours différents, il est corrigé. */
export function statusOf(id: string, recs: BotRec[]): Status { const L = seenIn(id, recs); return !L.length ? 'open' : L[0].fell ? 'fell' : L[1] && !L[1].fell && L[0].t - L[1].t > DAY / 2 ? 'solved' : 'dodged'; }
/** Tombé dedans, il revient vite ; évité, il laisse la place ; tenté sans que j'arrive jusqu'à lui, il attend un jour ou deux. */
const rest = (id: string, recs: BotRec[], now: number) => { const r = seenIn(id, recs)[0], d = r ? (now - r.t) / DAY : 0, tried = recs.reduce((a, x) => x.line === id && x.t > a ? x.t : a, 0); return r ? (r.fell ? Math.min(1.2, .3 + d / 2) : Math.min(1, .05 + d / (statusOf(id, recs) === 'solved' ? 45 : 14))) : tried ? Math.min(1, .3 + (now - tried) / DAY / 3) : 1; };
/** Les pièges d'une session, le plus rentable d'abord, jamais deux dans la même ouverture. */
export function pickTraps<T extends { trap: Trap; key: string }>(L: T[], recs: BotRec[] = [], n = 2, now = Date.now()): T[] {
  const out: T[] = []; for (const x of L.map(x => ({ x, s: x.trap.s * rest(x.trap.id, recs, now) })).sort((a, b) => b.s - a.s)) { if (out.some(o => o.key === x.x.key)) continue; out.push(x.x); if (out.length === n) break; } return out;
}
/** « 5 fois sur 10 ». */
export const often = (p: number) => { const k = Math.max(1, Math.min(9, Math.round(p * 10))); return `${k} fois sur 10`; };
export const plyLabel = (i: number, san: string) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}${san}`;
/** Le coup du bot : parmi ses bons coups, seulement ceux qu'un joueur de mon niveau joue vraiment, s'il y en a. */
export function plausible<T extends { uci: string }>(pool: T[], human: { uci: string; p: number }[] | null, floor = .05): T[] { if (!human?.length) return pool; const ok = new Set(human.filter(h => h.p >= floor).map(h => h.uci)), L = pool.filter(x => ok.has(x.uci)); return L.length ? L : pool; }
/** Le format du petit fichier d'écarts entre Maia et ma copie : taille de l'entête, entête JSON, puis pour chaque tableau ses échelles et ses valeurs sur 4 bits. */
export function patchModel(base: ArrayBuffer, delta: ArrayBuffer): ArrayBuffer {
  const n = new DataView(delta).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(delta, 4, n))) as { size: number; t: [number, number, number][] };
  if (H.size !== base.byteLength) throw new Error('ce fichier ne va pas avec ce modèle'); const out = base.slice(0), V = new DataView(out), D = new DataView(delta), B = new Uint8Array(delta); let p = 4 + n;
  for (const [off, rows, cols] of H.t) { const S = Array.from({ length: rows }, (_, r) => D.getFloat32(p + 4 * r, true)); p += 4 * rows; const N = rows * cols;
    for (let k = 0; k < N; k++) { const b = B[p + (k >> 1)], q = k & 1 ? b >> 4 : b & 15, x = q > 7 ? q - 16 : q; if (x) { const a = off + 4 * k; V.setFloat32(a, V.getFloat32(a, true) + x * S[(k / cols) | 0], true); } } p += (N + 1) >> 1; }
  return out;
}
