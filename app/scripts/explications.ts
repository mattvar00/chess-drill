/**
 * Ce que l'app dit de vraies erreurs, hors du téléphone : mêmes règles que pendant une partie contre le Némésis (app/bot.ts), Stockfish natif.
 *   npx tsx scripts/explications.ts cas.json sortie.json [nombre] [départ]
 * `cas.json` : [{ id, fen, joueU }]. Refuse nemesis/coach/banc/scelle.json : il ne sert qu'à noter une version finie.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildFault, type RawEval } from '../src/core/analysis';
import { Chess, tryMove, uciOf, uciToObj } from '../src/core/chess';
import { whyBad, whyGood } from '../src/core/explique';
import { deepen } from '../src/core/change';
import { prove, type Ask } from '../src/core/verifie';
import { advice, punish, troubles, type Moment } from '../src/core/relecture';
import { winPct } from '../src/core/winpct';
import { UciEngine } from './uci';

const [, , from, to, max = '999', skip = '0'] = process.argv; if (/scelle/.test(from)) throw new Error('le banc scellé ne se lit pas ici');
const L = (JSON.parse(readFileSync(from, 'utf8')) as { id: string; fen: string; joueU: string; avant?: string[] }[]).slice(+skip, +skip + +max), E = new UciEngine(), out: unknown[] = [];
const main = async () => {
  for (const x of L) {
    const side = new Chess(x.fen).turn(), my = (r: { cp: number | null; mate: number | null }) => { const w = winPct(r.cp, r.mate); return side === 'w' ? w : 100 - w; };
    const b = new Chess(x.fen), m = tryMove(b, uciToObj(x.joueU))!, A = await E.eval(x.fen, 18, 1), B = await E.eval(b.fen(), 20, 1), wb = my(A), wa = my(B);
    const f = buildFault({ id: 'x', sans: [], opp: '', t: 0, res: 'L' }, 20, x.fen, m, A as RawEval, B as RawEval, wb, wa, null); let R = B.pv;
    for (let k = 0; k < 2 && punish(x.fen, m.san, R).key < 0 && R.length < 9; k++) { const c = new Chess(b.fen()); if (!R.every(u => tryMove(c, uciToObj(u))) || c.isGameOver()) break; R = [...R, ...(await E.eval(c.fen(), 16, 1)).pv]; }
    const M: Moment = { i: 20, kind: 'miss', fen: x.fen, prev: null, san: m.san, uci: uciOf(m), good: A.best ? whyGood(f, x.fen, A.best, R, {}) : null, wb, wa, loss: wb - wa, find: null, why: whyBad(f, x.fen, m.san, R), reply: R, line: A.pv, me: null, level: null };
    const P = punish(x.fen, m.san, R), c = new Chess(b.fen()), sans: string[] = []; for (const u of R.slice(0, 8)) { const y = tryMove(c, uciToObj(u)); if (!y) break; sans.push(y.san); }
    let np = 0; const fort = process.env.FORT ? +process.env.FORT : 16, ask: Ask = async g => { try { const e = await E.eval(g, fort, 1); return { w: my(e), pv: e.pv }; } catch { return null; } }, V = await prove(M, async g => { np++; return ask(g); });
    let n = 0; const W = V && await deepen(M, V, x.avant ?? [], g => (n++, ask(g)), [60000, 60000]);
    out.push({ id: x.id, hist: x.avant ?? [], fen: x.fen, coup: m.san, wb: Math.round(wb), wa: Math.round(wa), suite: sans.join(' '), ko: troubles(M), ok: advice(M), ko2: V?.ko ?? [], ok2: V?.ok ?? [], ko3: W?.ko ?? [], ok3: W?.ok ?? [], ids: W?.ids, np, essais: n, tried: V?.tried, key: P.key, steps: P.steps.map(s => s.text), end: P.end });
  }
  writeFileSync(to, JSON.stringify(out, null, 1)); E.quit();
};
void main();
