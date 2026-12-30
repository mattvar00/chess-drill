/**
 * Le plan oublié. Entre le 8e et le 30e coup, je laisse filer la position petit à petit, sans gaffe, dans 22 % de mes rapides ; mes adversaires
 * dans 15 % (452 parties, décembre 2026). Une fois sur deux, un même bon coup était là à trois de mes tours ou plus, et je ne l'ai pas joué :
 * c'était le plan. On le montre sur la partie. Logique pure ; le moteur est appelé par scripts/nouvelles.ts.
 */
import { Chess, tryMove, uciToObj } from './chess';
import type { Lesson, Step } from './lecons';
import { gesture, purpose } from './neuf';
import { myWpOf } from './suivi';
import type { Game } from './types';

const FROM = 16, TO = 60, TURNS = 6, TOTAL = 20, CAP = 12;
export interface Slide { g: Game; at: number[]; from: number; to: number; loss: number }
/** Six de mes coups de suite qui coûtent 20 % de chances en tout, dont aucun plus de 12. Le pire passage de la partie, ou rien. */
export function slideOf(g: Game): Slide | null {
  const w = myWpOf(g); if (!w || g.tc !== 'rapid') return null; let out: Slide | null = null; const I: number[] = []; for (let i = FROM + (g.color === 'w' ? 0 : 1); i < Math.min(TO, w.length - 1, g.sans.length); i += 2) I.push(i);
  for (let a = 0; a + TURNS <= I.length; a++) { const at = I.slice(a, a + TURNS), L = at.map(i => Math.max(0, w[i] - w[i + 1])), loss = L.reduce((x, y) => x + y, 0), from = w[at[0]], to = w[at[TURNS - 1] + 1];
    if (loss >= TOTAL && Math.max(...L) <= CAP && from >= 35 && to <= from - 15 && (!out || loss > out.loss)) out = { g, at, from, to, loss }; }
  return out;
}
/** À chaque tour : les coups qui valent le meilleur (à 2 % près), et la suite du premier. */
export interface Turn { good: string[]; best: string[] }
const sans = (fen: string, ucis: string[]) => { const c = new Chess(fen), o: string[] = []; for (const u of ucis) { const m = tryMove(c, uciToObj(u)); if (!m) break; o.push(m.san); } return o; };
const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10), PTS = { W: 100, D: 50, L: 0 };
const signs = (g: Game, n: number): Step['e'] => { const o: NonNullable<Step['e']> = {}; if (g.wp) for (let i = 0; i < n; i++) { const d = Math.floor((g.wp[i] - g.wp[i + 1]) * (i % 2 ? -1 : 1)); if (d >= 5) o[i + 1] = [d >= 20 ? '??' : d >= 10 ? '?' : '?!', d]; } return Object.keys(o).length ? o : undefined; };

/** La leçon, si un même coup était bon à trois de mes tours au moins et si on sait dire à quoi il sert. */
export function planLesson(s: Slide, turns: (Turn | null)[]): { key: string; n: number; lesson: Lesson } | null {
  const { g } = s, black = g.color === 'b', fens = s.at.map(i => { const c = new Chess(); for (const x of g.sans.slice(0, i)) tryMove(c, x); return c.fen(); }), told = (san: string) => (black ? '…' : '') + san.replace(/[+#]$/, '');
  const seen = new Map<string, { k: number; uci: string; san: string }[]>();
  turns.forEach((t, k) => { if (!t) return; const mine = gesture(g.sans[s.at[k]]); for (const u of t.good) { const san = sans(fens[k], [u])[0]; if (!san) continue; const q = gesture(san); if (q === mine || /x|^K/.test(san)) continue;   // prendre n'est pas un plan, bouger son roi rarement
      const l = seen.get(q) ?? seen.set(q, []).get(q)!; if (!l.some(x => x.k === k)) l.push({ k, uci: u, san }); } });
  // la première fois montrée est la première où l'on sait dire à quoi le coup sert
  const cand = [...seen.values()].filter(l => l.length >= 3).map(l => { const at = l.findIndex(x => purpose(fens[x.k], x.uci)); return { l: at < 0 ? [] : l.slice(at), n: l.length, why: at < 0 ? '' : purpose(fens[l[at].k], l[at].uci) }; }).filter(x => x.why && x.l.length > 1).sort((a, b) => b.n - a.n || a.l[0].k - b.l[0].k)[0]; if (!cand) return null;
  const { l, n, why } = cand, M = told(l[0].san), first = l[0], last = l[l.length - 1], hist = (k: number) => g.sans.slice(0, s.at[k]).join(' '), G: Step['g'] = [day(g.t), PTS[g.res], g.opp, g.id], my = myWpOf(g)!, line = turns[first.k]!.best[0] === first.uci ? sans(fens[first.k], turns[first.k]!.best.slice(0, 3)) : [first.san];
  const p = (k: number) => { const m = tryMove(new Chess(fens[k]), g.sans[s.at[k]])!; return m.from + m.to; }, played = told(g.sans[s.at[last.k]]), later = last.k - first.k;
  const steps: Step[] = [
    { h: hist(first.k), g: G, m: line.join(' '), a: [[first.uci.slice(0, 4), 'ok']], k: 'ok', t: why, q: turns[first.k]!.good, e: signs(g, s.at[first.k]) },
    { h: hist(last.k), g: G, m: g.sans[s.at[last.k]], a: [[p(last.k), 'ko'], [last.uci.slice(0, 4), 'ok']], k: 'ko', t: `${later} coup${later > 1 ? 's' : ''} plus tard, ${M} est encore là. Tu joues ${played}, et tes chances tombent à ${Math.round(my[s.at[last.k] + 1])} %.`, e: signs(g, s.at[last.k] + 1) }];
  return { key: `Plan: ${g.id}|${black ? 1 : 0}`, n, lesson: { t: 'Tes chances ont filé, sans gaffe', b: [], i: [{ h: 'Un bon coup restait là', i: `Contre ${g.opp}, tes chances passent de ${Math.round(s.from)} à ${Math.round(s.to)} % en ${TURNS} coups, sans aucune gaffe. Pendant ce temps, un même coup était bon ${n} fois, et tu ne l'as pas joué. À toi de le trouver.`,
    n: `possible ${n} fois`, r: `Si rien ne se passe, cherche le coup que tu repousses depuis plusieurs tours : ici, ${M}.`, w: why, s: steps, p: [[G[0], G[1], g.sans.slice(0, s.at[first.k] + 1).join(' '), g.id]] }] } };
}
