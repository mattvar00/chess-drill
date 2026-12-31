/**
 * La position ratée, tout de suite, contre plusieurs réponses : je rejoue le bon coup, il répond ce qu'on lui répond vraiment, et je tiens encore
 * deux coups. Puis la même chose contre une autre réponse. Trouver le bon coup une fois peut être de la mémoire ; le tenir contre trois suites, non.
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { at, replies, telling, troubles, type Moment } from '../core/relecture';
import type { Color } from '../core/types';
import { winPct } from '../core/winpct';
import { mainEngine, type EngineResult } from '../engine/stockfish';
import { maiaMoves } from '../engine/maia';
import type { Board } from '../ui/board';
import { icon } from '../ui/dom';
import { rich } from '../ui/notation';

/** Une perte (points de chances) refusée ; mes coups après sa réponse. */
const BAD = 7, HOLD = 2, BLANK = { i: 0, kind: 'miss' as const, prev: null, good: null, wb: 50, wa: 50, loss: 0, find: null, line: [], me: null, level: null };
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
export interface Replayed { movable(): Color | null; onMove(m: Move): void; stop(): void }
/** Jouer d'ici : depuis n'importe quel coup de la partie, sans fin. Mêmes règles qu'une partie contre lui : une faute est refusée et expliquée. */
export const playFrom = (board: Board, o: Opts, i: number): Replayed => replayMoment(board, null, o, i);
interface Opts { side: Color; sans: string[]; level: number; known: (fen: string, uci: string) => boolean; say: (html: string) => void; done: (held: number, of: number) => void; /** La barre : mes chances, ou rien. */ gauge: (w: number | null) => void }
/** `known` : un coup de mon cours n'est jamais contesté. `say` : le texte sous l'échiquier ; `done` : combien de réponses tenues du premier coup, sur combien. */
export function replayMoment(board: Board, m: Moment | null, o: Opts, from = m?.i ?? 0): Replayed {
  let game = new Chess(), last: Move | null = null, turn: Color | null = null, dead = false, round = 0, mineLeft = 0, slips = 0, tries = 0, held = 0, before: Promise<EngineResult | null> = Promise.resolve(null), answers: string[] = [], hint = '';
  const marks: boolean[] = [], me = o.side, evalOf = (fen: string, depth = 13, ms = 420, lines = 1) => mainEngine().then(e => e.eval(fen, depth, ms, lines)).catch(() => null);
  const mine = (e: EngineResult | null, g: Chess) => { if (g.isGameOver()) return g.isCheckmate() ? (g.turn() === me ? 0 : 100) : 50; if (!e) return null; const w = winPct(e.cp, e.mate); return me === 'w' ? w : 100 - w; };
  const base = () => { game = new Chess(); last = null; for (const s of o.sans.slice(0, from)) last = tryMove(game, s); }, paint = (slide = false) => board.set(game, me, last, slide);
  const dots = () => !m ? '' : `<div class="rj-d" role="img" aria-label="${marks.length} réponse${marks.length > 1 ? 's' : ''} jouée${marks.length > 1 ? 's' : ''} sur ${answers.length || 1}">${(answers.length ? answers : ['']).map((_, i) => `<i class="${marks[i] == null ? (i === round ? 'on' : '') : marks[i] ? 'ok' : 'ko'}">${marks[i] == null ? '' : icon(marks[i] ? 'check' : 'close')}</i>`).join('')}</div>`;
  const text = (h: string, p = '') => o.say(`${dots()}<h2><span>${h}</span></h2>${p ? `<p>${p}</p>` : ''}`);
  // ses réponses au bon coup : ce que jouent les gens de mon niveau, la meilleure comprise ; cherchées pendant que je réfléchis
  const ready = (async () => { if (!m) return []; const c = new Chess(m.fen); if (!m.good || !tryMove(c, uciToObj(m.good.uci)) || c.isGameOver()) return []; const fen = c.fen(), hist = [...o.sans.slice(0, m.i)], k = new Chess(), u: string[] = []; for (const s of hist) { const x = tryMove(k, s); if (x) u.push(uciOf(x)); }
    const [e, h] = await Promise.all([evalOf(fen, 13, 700, 4), maiaMoves(fen, [...u, m.good.uci], o.level, 4000)]); return replies(h, (e?.lines ?? []).map(l => l.pv[0]).filter((x): x is string => !!x), e?.best ?? null); })();

  function start(): void { if (dead) return; base(); paint(); turn = me; mineLeft = m ? HOLD + 1 : Infinity; slips = tries = 0; hint = ''; o.gauge(null); before = evalOf(game.fen(), 14, 600);
    if (!m) { void before.then(e => { if (!dead && turn === me) o.gauge(mine(e, game)); }); if (game.turn() !== me) void theirs(); else text('À toi', 'Joue. Une faute t\'arrête, comme en partie.'); return; }
    text(round ? 'Il répondra autrement' : 'À toi, depuis ton erreur', round ? 'Rejoue le bon coup, puis tiens deux coups.' : 'Joue le bon coup. Il ne répondra pas toujours pareil.'); }
  async function theirs(): Promise<void> {
    turn = null; await wait(420); if (dead) return; let u: string | null | undefined;
    if (mineLeft === HOLD) { answers = answers.length ? answers : await ready; if (dead) return; u = answers[round]; } else { const h = await maiaMoves(game.fen(), game.history({ verbose: true }).map(uciOf), o.level, 2500), e = await evalOf(game.fen(), 12, 350, 3); if (dead) return; const good = (e?.lines ?? []).map(l => l.pv[0]).filter(Boolean); u = h?.find(x => good.includes(x.uci))?.uci ?? e?.best; }
    const fen = game.fen(), x = u ? tryMove(game, uciToObj(u)) : null; if (!x) return win(); last = x; paint(true); if (game.isGameOver()) return win(); before = evalOf(game.fen(), 14, 600); { const g = game, b = before; void b.then(e => { if (!dead && b === before) o.gauge(mine(e, g)); }); } turn = me; tries = 0; hint = '';
    text(rich(at(game.history().length - 1, x.san)), `${rich(telling(fen, x, false))} À toi.`.trim()); }
  function win(): void { turn = null; if (!m) { text(game.isCheckmate() ? (game.turn() === me ? 'Mat' : 'Mat, tu gagnes') : 'Nulle'); o.done(0, 0); return; } marks[round] = !slips; if (!slips) held++; round++; const more = round < answers.length;
    text(slips ? 'Tenu, avec de l\'aide' : 'Tenu', more ? 'La même position, une autre réponse.' : ''); if (more) void wait(1500).then(start); else void wait(900).then(() => { if (!dead) o.done(held, Math.max(1, answers.length)); }); }
  async function onMove(x: Move): Promise<void> {
    if (turn !== me) return; const fen = game.fen(), prev = last, first = mineLeft === HOLD + 1, good = m?.good?.uci ?? '', sent = tryMove(game, { from: x.from, to: x.to, promotion: x.promotion ?? 'q' }); if (!sent) return; turn = null; last = sent; paint(true); const u = uciOf(sent); let ok = first ? u === good || o.known(fen, u) : u === hint || o.known(fen, u), reply: string[] = [], best = first ? good : '';
    if (!ok) { let [a, b] = await Promise.all([before, evalOf(game.fen())]); if (dead) return; let wb = mine(a, new Chess(fen)), wa = mine(b, game);
      if (wb != null && wa != null && wb - wa >= BAD && wb - wa < 25) { [a, b] = await Promise.all([evalOf(fen, 17, 900), evalOf(game.fen(), 17, 900)]); if (dead) return; wb = mine(a, new Chess(fen)) ?? wb; wa = mine(b, game) ?? wa; }
      ok = wb == null || wa == null || wb - wa < BAD; reply = b?.pv.length ? b.pv : b?.best ? [b.best] : []; if (!first) best = a?.best ?? ''; }
    if (!ok) { slips++; tries++; game.undo(); last = prev; board.set(game, me, last); board.refuse(sent); turn = me; const why = troubles({ ...(m ?? BLANK), wb: 50, wa: 50, fen, san: sent.san, uci: u, reply, why: '' })[0] ?? '';
      if (tries >= 2 && best) { hint = best; board.demo(best.slice(0, 2), best.slice(2, 4)); const y = tryMove(new Chess(fen), uciToObj(best)); text(y ? rich(at(game.history().length, y.san)) : 'Regarde la flèche', y ? rich(telling(fen, y, true)) : ''); } else text(`Pas ${rich(at(game.history().length, sent.san))}`, rich(why)); return; }
    // un autre bon coup que celui de la leçon : ses réponses prévues n'ont plus de sens, il répond à celui-là
    if (first && m && u !== good) { game.undo(); last = prev; paint(); turn = me; text('Bon aussi', `Ici, travaillons ${rich(at(m.i, m.good!.san))}.`); return; }
    mineLeft--; if (mineLeft) board.right(sent.to); else board.cheer(sent.to); if (!mineLeft || game.isGameOver()) { await wait(500); if (!dead) win(); return; } void theirs(); }
  start();
  return { movable: () => turn, onMove: x => { void onMove(x); }, stop: () => { dead = true; turn = null; } };
}
