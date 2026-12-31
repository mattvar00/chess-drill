/**
 * Pourquoi : ce que perd ton coup, ce que gagne le bon, en une phrase chacun, avec les coups qui le montrent sur l'échiquier.
 * On ne dit que ce qui se lit dans la suite du moteur. Une position dont on ne sait rien dire de concret n'est pas posée en exercice :
 * trouver un coup sans comprendre pourquoi n'apprend rien.
 */
import { Chess, tryMove } from './chess';
import type { Fault } from './analysis';
import { quietReply, threat } from './calm';
import { balance } from './puzzle';
import type { Color } from './types';

const sans = (line: string) => line.split(/\s+/).map(t => t.replace(/^\d+\.+/, '')).filter(Boolean);
const NAMES: Record<string, [string, string]> = { q: ['la dame', 'deux dames'], r: ['une tour', 'deux tours'], b: ['un fou', 'deux fous'], n: ['un cavalier', 'deux cavaliers'], p: ['un pion', 'pions'] };
const count = (fen: string, c: Color) => { const o: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 }; for (const x of fen.split(' ')[0]) { const l = x.toLowerCase(); if (l in o && (x === l) === (c === 'b')) o[l]++; } return o; };
const list = (o: Record<string, number>) => { const w = [...'qrbnp'].filter(t => o[t] > 0).map(t => o[t] === 1 ? NAMES[t][0] : t === 'p' ? `${['deux', 'trois', 'quatre'][o[t] - 2] ?? o[t]} pions` : NAMES[t][1]); return w.length > 1 ? `${w.slice(0, -1).join(', ')} et ${w[w.length - 1]}` : w[0] ?? ''; };
/** Ce que `side` prend entre deux positions, en pièces et pas en points : « une tour », « la dame contre une tour », « la qualité ». */
export function haul(from: string, to: string, side: Color): string {
  const him: Color = side === 'w' ? 'b' : 'w', lost = (c: Color) => { const a = count(from, c), b = count(to, c), o: Record<string, number> = {}; for (const t in a) o[t] = Math.max(0, a[t] - b[t]); return o; }, got = lost(him), paid = lost(side);
  for (const t of 'qrbnp') { const k = Math.min(got[t], paid[t]); got[t] -= k; paid[t] -= k; }
  for (const [x, y] of [['b', 'n'], ['n', 'b']]) { const k = Math.min(got[x], paid[y]); got[x] -= k; paid[y] -= k; }   // fou contre cavalier : un échange
  const n = (o: Record<string, number>) => Object.values(o).reduce((a, v) => a + v, 0);
  if (got.r === 1 && paid.b + paid.n === 1 && n(got) - got.p === 1 && n(paid) - paid.p === 1 && got.p >= paid.p) return got.p > paid.p ? `la qualité et ${list({ p: got.p - paid.p })}` : 'la qualité';
  const g = list(got), d = list(paid); return !g ? '' : d ? `${g} contre ${d}` : g;
}
const lastTo = (fen: string, san: string) => { const m = tryMove(new Chess(fen), san); return m?.captured ? m.to : null; };
interface End { mate: boolean; queen: boolean; gain: number; what: string; line: string[] }
/** Ce que `side` obtient en suivant une suite : un mat, une dame, du matériel qui n'est pas repris au coup d'après. Dix demi-coups au plus. */
function harvest(fen: string, side: Color, line: string[]): End | null {
  const c = new Chess(fen), b0 = balance(fen, side), ok: string[] = [], bal: number[] = [], at: string[] = [], mine: boolean[] = [];
  for (const s of line.slice(0, 11)) { const me = c.turn() === side, m = tryMove(c, s); if (!m) break; ok.push(m.san); at.push(c.fen()); bal.push(balance(c.fen(), side) - b0); mine.push(me);
    if (c.isCheckmate()) return me ? { mate: true, queen: false, gain: bal[bal.length - 1], what: '', line: ok } : null; }
  let best: End | null = null;
  // un gain compte s'il tient encore après la réponse et le coup suivant ; on garde le premier, sauf si un bien plus gros suit de près
  for (let k = 0; k < Math.min(ok.length, 8); k++) { if (!mine[k]) continue; 
    // la suite s'arrête sur cette prise, et il peut reprendre : on n'en sait rien
    if (k === ok.length - 1) { const z = new Chess(at[k]), sq = lastTo(k ? at[k - 1] : fen, ok[k]); if (sq && (z.attackers(sq as never, side === 'w' ? 'b' : 'w') as string[]).length) continue; }
    const had: End | null = best, e: number = k + 1 < ok.length && bal[k + 1] < bal[k] ? k + 1 : k, kept = Math.min(bal[k], bal[e], ...(k + 3 < bal.length ? [bal[k + 3]] : []));
    if (kept >= 1 && (!had || kept >= (had as End).gain + 2)) { const what = haul(fen, at[e], side), queen: boolean = ok[k].includes('=Q') || !!(had as End | null)?.queen; if (what || queen) best = { mate: false, queen, gain: kept, what, line: ok.slice(0, e + 1) }; } }
  return best;
}
export interface Reason {
  /** Ce que coûte ton coup, puis ce que fait le bon (vides quand il n'y a rien de sûr à dire). */
  you: string; best: string;
  /** Les coups à montrer : le tien et sa punition, le bon et sa suite. */
  youLine: string[]; bestLine: string[];
}
const GONE = 'ton avantage disparaît.';
const memo = new WeakMap<Fault, Reason | null>();
/** Peut-on l'expliquer à quelqu'un qui n'a pas trouvé ? « Ton avantage disparaît » sans dire ce que gagne le bon coup, non. */
export const isClear = (f: Fault) => { const r = reasonOf(f); return !!r && (!!r.best || r.you !== GONE); };
/** La raison d'une faute, ou null quand la suite ne montre rien de concret. */
export function reasonOf(f: Fault): Reason | null {
  if (memo.has(f)) return memo.get(f)!; const out = find(f); memo.set(f, out); return out;
}
function find(f: Fault): Reason | null {
  const him: Color = f.side === 'w' ? 'b' : 'w', played = [f.played.san, ...sans(f.played.refut)], good = [f.best.san, ...sans(f.best.suite)], still = (w: number) => Math.abs(w - 50) <= .6;
  const bad = harvest(f.fen, him, played), win = harvest(f.fen, f.side, good), wb = f.played.wp_before, wa = f.played.wp_after;
  let you = '', youLine = played.slice(0, 2);
  if (bad?.mate) { you = bad.line.length <= 2 ? 'il te mate au coup suivant.' : `il te mate en ${Math.floor(bad.line.length / 2)} coups.`; youLine = bad.line; }
  else if (bad?.queen) { you = 'son pion va à dame.'; youLine = bad.line; }
  else if (bad) { you = `tu perds ${bad.what}.`; youLine = bad.line; }
  else { const c = new Chess(f.fen), q = quietReply(f), t = tryMove(c, f.played.san) && q ? threat(c.fen(), q) : ''; if (t) you = t.replace(/^Il/, 'il'); else if (wb >= 65 && wa <= 55) you = GONE; }
  let best = '', bestLine = good.slice(0, 1);
  if (win?.mate) { best = win.line.length === 1 ? 'c\'est mat.' : `mat en ${Math.ceil(win.line.length / 2)} coups.`; bestLine = win.line; }
  else if (win?.queen) { best = 'ton pion va à dame.'; bestLine = win.line; }
  else if (win) { best = `tu gagnes ${win.what}.`; bestLine = win.line; }
  else if (f.phase === 'finale' && still(wb) && wa <= 35) best = 'tu tiens la nulle.';
  return you || best ? { you, best, youLine, bestLine } : null;
}
