/**
 * Arena : une ouverture jouée contre les coups réels des joueurs 1800-2200 de Lichess (blitz et rapide), environ deux minutes.
 * La partie s'arrête au 12e coup, ou un peu plus loin tant qu'on est tous les deux dans le cours : on joue l'ouverture, pas la suite.
 * L'adversaire entre toujours dans l'ouverture choisie. Lancée depuis une vraie partie (`g`), il rejoue d'abord les coups de cet adversaire-là.
 * Hors de la base, Maia puis Stockfish prennent le relais. Aucune aide pendant la partie ; le moteur la lit au fur et à mesure,
 * et le verdict (tes chances, en pourcentage) tombe tout de suite à la fin. Les erreurs partent dans Fautes comme celles des vraies parties.
 */
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { analyseGame } from '../core/book';
import { buildFault, FAULT_LOSS, type Fault, type RawEval } from '../core/analysis';
import { winPct } from '../core/winpct';
import type { Color, Game } from '../core/types';
import { inOpening, nearBranch, refBranch } from '../core/drill';
import { ecoName } from '../core/review';
import { myWp } from '../core/stats';
import { mainEngine, type EngineResult } from '../engine/stockfish';
import { Board } from '../ui/board';
import { coachUnderBoard, coachSay, type Mood } from '../ui/coach';
import { $, esc, icon } from '../ui/dom';
import { SFX } from '../ui/sound';
import { loopUrl } from './loop';
import { BOOK, BR, REP, addFaults, logEvents, markActive, save, store } from './store';
import { courseLines } from '../core/trunk';
import { lineTitle } from '../core/names';
import { evId, type Ev } from '../core/journal';
import { maiaLoad, maiaMoves, pickMaia } from '../engine/maia';
import { lineUrl } from './session';
import { famOf } from './trunk';
import { redirect } from './nav';

export type ArenaMode = 'r' | 'p';
export interface ArenaRec { t: number; sys: string; mode: ArenaMode; w: number; verdict: string; dev: number | null; errs: number; moves: string[]; /** La vraie partie rejouée, s'il y en a une. */ g?: string }

/** Fin de l'ouverture : 12 coups chacun, 16 au plus tant que la position est encore dans le cours. */
export const ARENA_MOVES = 12;
const ARENA_MAX = 16;
/** Demi-coups pendant lesquels l'adversaire reste dans l'ouverture choisie. */
const ENTRY = 8;
const MIN_GAMES = 10, OPP_DEPTH = 12, OPP_TIME = 700, REVIEW_DEPTH = 13, REVIEW_TIME = 400, KEEP = 60, SHOWN = 3;

/** La suite d'une ligne : dix coups chacun, à partir de sa dernière position. */
const SUITE_MOVES = 10;
/** `next` : la page qui suit (la ligne d'après, ou la révision en cours). */
export const suiteUrl = (line: string, back: string, next?: string) => `#/arena/${BR[line].sys.id}?${new URLSearchParams({ l: line, r: back, ...(next ? { s: next } : {}) }).toString()}`;
export const arenaUrl = (sys: string, g?: string, back?: string) => { const q = new URLSearchParams({ ...(g ? { g } : {}), ...(back ? { r: back } : {}) }).toString(); return `#/arena/${sys}${q ? '?' + q : ''}`; };

/** Tes chances (0-100) à la fin de l'ouverture d'une partie analysée. */
export const openingWp = (g: Game, ply = ARENA_MOVES * 2) => { const w = myWp(g); return w && w.length > 10 ? Math.round(w[Math.min(ply, w.length - 1)]) : null; };
export const TROUBLE = 35;
/** Le nom de l'ouverture d'une partie : celui du cours si elle y est vraiment arrivée, sinon celui de Chess.com. */
const nameOf = (g: Game, sys: string) => (inOpening(g, BR) ? '' : ecoName(g.eco)) || famOf(sys).name;
export interface Trouble { g: Game; sys: string; name: string; w: number }
/** Une ouverture qui a mal tourné : tu en sors à 35 % ou moins. */
export function troubleIn(g: Game): Trouble | null {
  const w = openingWp(g), id = nearBranch(g, BR); if (w == null || w > TROUBLE || !id) return null;
  const sys = BR[id].sys.id; return { g, sys, name: nameOf(g, sys), w };
}
/** Celle de la journée qui a le plus mal tourné, tant que tu ne l'as pas rejouée ici. */
export function troubleOf(day: Game[]): Trouble | null {
  const done = (t: Trouble) => (store.state.arena ?? []).some(r => r.g === t.g.id || (r.sys === t.sys && r.t > t.g.t * 1000));
  return day.map(troubleIn).filter((t): t is Trouble => !!t && !done(t)).sort((a, b) => a.w - b.w)[0] ?? null;
}

/** Le verdict sur la position finale, d'après tes chances de gain (0-100). */
export function verdictOf(w: number): { label: string; cls: string } {
  if (w >= 85) return { label: 'Gagnant', cls: 'W' };
  if (w >= 60) return { label: 'Mieux', cls: 'W' };
  if (w > 40) return { label: 'Égal', cls: 'D' };
  if (w > 15) return { label: 'Moins bien', cls: 'L' };
  return { label: 'Perdant', cls: 'L' };
}

const sysOf = (id: string) => { for (const b of REP.blocs) { const s = b.systemes.find(x => x.id === id); if (s) return { sys: s, side: b.side }; } return null; };
/** Lichess note le roque « roi prend tour » (e1h1) ; chess.js veut e1g1. */
function castleFix(c: Chess, u: string): string {
  const p = c.get(u.slice(0, 2) as never) as { type: string } | null | undefined;
  if (p?.type !== 'k') return u;
  return ({ e1h1: 'e1g1', e1a1: 'e1c1', e8h8: 'e8g8', e8a8: 'e8c8' } as Record<string, string>)[u] ?? u;
}
/** Les coups des joueurs de ton niveau dans cette position, via le serveur de l'app (qui garde le jeton Lichess). */
async function humanMoves(ucis: string[]): Promise<{ tot: number; moves: { uci: string; san: string; n: number }[] } | null> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 5000);
  try { const r = await fetch('/api/explorer?play=' + ucis.join(','), { signal: ctl.signal }); if (!r.ok) return null; return await r.json(); }
  catch { return null; } finally { clearTimeout(t); }
}
/** Un coup au hasard selon sa fréquence, ou le plus joué. */
function draw<T extends { n: number }>(pool: T[], mode: ArenaMode): T {
  if (mode === 'p') return pool[0]; let x = Math.random() * pool.reduce((s, m) => s + m.n, 0);
  for (const m of pool) { x -= m.n; if (x <= 0) return m; } return pool[0];
}
const raw = (e: EngineResult): RawEval => ({ cp: e.cp, mate: e.mate, best: e.best, pv: e.pv.length ? e.pv : [e.best].filter((u): u is string => !!u) });

/**
 * Le coup d'un joueur de mon niveau : tiré de la base Lichess si elle a assez de parties, sinon Maia, sinon le moteur.
 * `sure` : le plus joué plutôt qu'un tirage.
 */
export async function levelMove(game: Chess, ucis: string[], level: number, sure = false): Promise<{ uci: string; note: string } | null> {
  const h = await humanMoves(ucis);
  if (h && h.tot >= MIN_GAMES && h.moves.length) { const pick = draw(sure ? [h.moves[0]] : h.moves.filter(m => m.n >= h.tot * 0.02), sure ? 'p' : 'r'); return { uci: castleFix(game, pick.uci), note: `${Math.round(100 * pick.n / h.tot)} % des joueurs de ton niveau jouent ce coup.` }; }
  const mm = await maiaMoves(game.fen(), ucis, level), pick = mm ? pickMaia(mm, sure) : null;
  if (pick) return { uci: pick.uci, note: `${Math.max(1, Math.round(100 * pick.p))} % des joueurs de ton niveau joueraient ce coup.` };
  try { const u = (await (await mainEngine()).eval(game.fen(), OPP_DEPTH, OPP_TIME, 1)).best; return u ? { uci: u, note: '' } : null; } catch { return null; }
}
/** Les coups de l'adversaire qui mènent dans l'ouverture : position → coups du cours. */
function entryBook(ids: string[], side: Color): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const id of ids) for (const br of sysOf(id)?.sys.branches ?? []) { const c = new Chess();
    for (const m of br.moves.slice(0, ENTRY)) { const k = fenKey(c.fen()), his = c.turn() !== side, x = tryMove(c, m.san); if (!x) break; if (his) { if (!out.has(k)) out.set(k, new Set()); out.get(k)!.add(uciOf(x)); } } }
  return out;
}

export function mountArena(root: HTMLElement, sysId: string, from: Game | null, back: string, setHead: (title: string, sub: string) => void, suite?: { line: string; next?: string }): () => void {
  const S = sysOf(sysId);
  if (!S) { redirect('#/rep'); return () => { /* rien */ }; }
  const side: Color = S.side, fam = famOf(sysId), entry = entryBook([...new Set([sysId, ...fam.ids])], side);
  // la suite d'une ligne : la partie commence là où la ligne s'arrête
  const cl = suite ? courseLines(sysId).find(l => l.id === suite.line) : undefined, line = cl ? BR[cl.id].br : null;
  const pre = cl && line ? line.moves.slice(0, cl.path.length * 2 - (side === 'w' ? 1 : 0)).map(m => m.uci) : [], off = pre.length;
  const title = line ? lineTitle(line.titre) : from ? nameOf(from, sysId) : fam.name;
  let mode: ArenaMode = store.state.arena?.[0]?.mode ?? 'r';

  root.innerHTML = `<div class="trainer cours"><div class="tboard"><div id="board"></div></div>
    <div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div id="arenaEnd"></div><div class="actions" id="actions"></div></div></div></div>`;
  coachUnderBoard($('.trainer', root), $('#coach', root));
  const coach = $('#coach', root), actions = $('#actions', root), endBox = $('#arenaEnd', root);
  const say = (mood: Mood, head: string, text = '') => { coach.innerHTML = coachSay(mood, `<p class="lead">${head}</p>${text ? `<p class="why">${text}</p>` : ''}`); };

  let game = new Chess(), last: Move | null = null, busy = true, over = false, dead = false, round = 0;
  let looks: Promise<EngineResult | null>[] = [];   // le moteur lit chaque position pendant que tu joues : le verdict n'attend pas
  const look = () => { const fen = game.fen(); looks.push(mainEngine().then(e => e.eval(fen, REVIEW_DEPTH, REVIEW_TIME, 1)).catch(() => null)); };
  const ucis: string[] = [];
  const board = new Board($('#board', root), { movable: () => (busy || over ? null : side), onMove: m => { void mine(m); } });
  /** L'échiquier au départ : vide, ou au bout de la ligne. */
  const lay = () => { game = new Chess(); last = null; ucis.length = 0; for (const u of pre) { last = tryMove(game, uciToObj(u)); ucis.push(u); } };
  const paint = (anim = false) => board.set(game, side, last, anim);
  const moveNo = () => Math.floor(game.history().length / 2) + 1;
  const done = () => { const n = game.history().length; if (line) return game.isGameOver() || n >= off + SUITE_MOVES * 2; return game.isGameOver() || n >= ARENA_MAX * 2 || (n >= ARENA_MOVES * 2 && !BOOK[side][fenKey(game.fen())]); };
  const sub = () => setHead(line ? 'La suite' : title, line ? `Coup ${Math.min(SUITE_MOVES, Math.floor((game.history().length - off) / 2) + 1)} sur ${SUITE_MOVES}` : moveNo() <= ARENA_MOVES ? `Coup ${moveNo()} sur ${ARENA_MOVES}` : `Coup ${moveNo()}, toujours dans ton cours`);
  /** Il joue comme dans ta vraie partie tant que tu y joues les mêmes coups. */
  const asBefore = () => { const h = game.history(), sans = from?.sans; return sans && h.length < sans.length && h.every((m, i) => m === sans[i]) ? sans[h.length] : null; };
  const started = () => game.history().length > (line ? off + 1 : side === 'w' ? 0 : 1);
  const btns = () => {
    actions.className = 'actions';
    // avant ton premier coup, on peut changer d'adversaire ; ensuite, seulement arrêter
    actions.innerHTML = over ? '' : started() || from || line ? `<button class="btn" id="aStop">${icon('close')}Arrêter là</button>` : `<button class="btn" id="aMode" aria-label="Changer d'adversaire">${icon('flip')}${mode === 'r' ? 'Il varie ses coups' : 'Il joue le coup le plus fréquent'}</button>`;
    actions.querySelector('#aStop')?.addEventListener('click', () => { if (!over && !busy) void finish(); });
    actions.querySelector('#aMode')?.addEventListener('click', () => { if (!busy) { mode = mode === 'r' ? 'p' : 'r'; restart(); } });
  };
  /** La partie est finie : les deux sorties, sur un rang, comme à la fin d'une ligne. Elles restent en bas de l'écran si le bilan défile. */
  const endBtns = () => {
    $('.trainer', root).classList.add('fin');
    actions.className = 'actions tduo'; const again = (pri: boolean) => `<a class="btn${pri ? ' pri' : ''}" href="${location.hash}" id="aAgain">${icon('restart')}Rejouer</a>`;
    actions.innerHTML = suite?.next ? `${again(false)}<a class="btn pri" href="${esc(suite.next)}">Ligne suivante</a>` : `<a class="btn" href="${back}">Terminer</a>${again(true)}`;
    $('#aAgain', actions).addEventListener('click', e => { e.preventDefault(); restart(); });
  };

  // le niveau de l'adversaire : ton classement dans ta dernière partie
  const level = [...store.games].sort((a, b) => b.t - a.t)[0]?.myElo || 1850;
  void maiaLoad().catch(() => { /* le moteur prendra le relais */ });
  async function engineMove(): Promise<string | null> {
    try { const e = await mainEngine(); return (await e.eval(game.fen(), OPP_DEPTH, OPP_TIME, 1)).best; } catch { return null; }
  }
  /** Son coup : celui d'un joueur de ton niveau si la base en a assez, sinon celui du moteur. */
  async function opponent() {
    busy = true; sub(); const my = round;
    if (line && !started()) { await new Promise(r => setTimeout(r, 700)); if (dead || my !== round) return; }   // le temps de voir où la ligne s'arrête
    const same = asBefore(), h = same ? null : await humanMoves(ucis); if (dead || my !== round) return;
    const inside = !line && ucis.length < ENTRY ? entry.get(fenKey(game.fen())) : undefined;
    let u: string | null = null, note = '';
    if (same) { u = uciOf(tryMove(new Chess(game.fen()), same)!); note = `Comme ${esc(from!.opp)}.`; }
    else if (inside) {   // il entre dans l'ouverture : parmi les coups du cours, selon leur fréquence
      const pool = (h?.moves ?? []).map(m => ({ ...m, uci: castleFix(game, m.uci) })).filter(m => inside.has(m.uci));
      const all = pool.length ? pool : [...inside].map(uci => ({ uci, san: '', n: 1 })); u = draw(all, mode).uci;
    } else if (h && h.tot >= MIN_GAMES && h.moves.length) {
      const pool = mode === 'p' ? [h.moves[0]] : h.moves.filter(m => m.n >= h.tot * 0.02);
      const pick = draw(pool, mode);
      u = castleFix(game, pick.uci); note = `${Math.round(100 * pick.n / h.tot)} % des joueurs de ton niveau jouent ce coup.`;
    } else {
      // plus assez de parties dans la base : Maia joue comme un humain de ton niveau ; le moteur ne sert que si Maia ne répond pas
      const mm = await maiaMoves(game.fen(), ucis, level), pick = mm ? pickMaia(mm, mode === 'p') : null; if (dead || my !== round) return;
      if (pick) { u = pick.uci; note = `${Math.max(1, Math.round(100 * pick.p))} % des joueurs de ton niveau joueraient ce coup.`; }
      else { u = await engineMove(); note = ''; }
    }
    if (dead || my !== round) return;
    const m = u ? tryMove(game, uciToObj(u)) : null;
    if (!m) { say('oops', 'Le moteur ne répond pas', 'Réessaie dans un instant : il se charge dans le téléphone la première fois.'); busy = false; return; }
    ucis.push(uciOf(m)); last = m; look(); paint(true);
    say('idle', `Il joue ${esc(m.san)}.`, started() ? note : intro());
    if (done()) return finish();
    busy = false; sub();
  }
  async function mine(m: Move) {
    if (busy || over) return;
    const made = tryMove(game, { from: m.from, to: m.to, promotion: m.promotion ?? 'q' }); if (!made) return;
    ucis.push(uciOf(made)); last = made; look(); paint(true); btns();
    if (done()) return finish();
    await new Promise(r => setTimeout(r, 250)); if (dead) return;
    await opponent();
  }

  /** La relecture : chaque position évaluée, puis le verdict, la sortie du cours et les erreurs. */
  async function finish() {
    over = true; busy = true; btns(); paint();
    const sans = game.history(), n = sans.length, t = Date.now();
    say('talk', line ? 'Dix coups joués.' : 'Fin de l\'ouverture.', 'Le moteur termine sa lecture…');
    const got = await Promise.all(looks); if (dead) return;
    if (n < off + 2 || got.every(e => !e)) { say('oops', line ? 'Pas de verdict' : 'Fin de l\'ouverture', n < off + 2 ? 'Pas encore de coup à juger.' : 'Le moteur ne démarre pas : pas de verdict cette fois.'); busy = false; endBtns(); return; }
    const evs: EngineResult[] = []; got.forEach((e, i) => evs.push(e ?? evs[i - 1] ?? { cp: 0, mate: null, best: null, pv: [], alt: null }));
    const at = (i: number) => evs[i - off];   // la lecture commence là où la partie commence
    const wp = (i: number) => { if (i === n && game.isGameOver()) return game.isCheckmate() ? (game.turn() === side ? 0 : 100) : 50; const w = winPct(at(i).cp, at(i).mate); return side === 'w' ? w : 100 - w; };
    const final = wp(n), V = verdictOf(final);
    const isMine = (i: number) => (i % 2 === 0) === (side === 'w');
    // tes erreurs : les coups qui t'ont coûté le plus de chances
    const f = new Chess(), fens: string[] = [], moves: Move[] = [];
    for (const s of sans) { fens.push(f.fen()); moves.push(tryMove(f, s)!); }
    const errs = sans.map((_, i) => i).filter(i => i >= off && isMine(i) && wp(i) - wp(i + 1) >= FAULT_LOSS).sort((a, b) => (wp(b) - wp(b + 1)) - (wp(a) - wp(a + 1))).slice(0, SHOWN).sort((a, b) => a - b);
    const gid = `arena:${sysId}:${t}`, pseudo = { id: gid, sans, opp: 'Arena', t: Math.floor(t / 1000), res: (V.cls as 'W' | 'D' | 'L') };
    const faults: Fault[] = errs.flatMap(i => { const ft = buildFault(pseudo, i, fens[i], moves[i], raw(at(i)), raw(at(i + 1)), wp(i), wp(i + 1), i ? moves[i - 1] : null); return ft ? [{ ...ft, opening: S!.sys.titre }] : []; });
    if (faults.length) await addFaults(faults);
    // la sortie du cours
    const A = analyseGame(BOOK, BR, sans, side);
    const dev = A.status === 'dev' && (A.ply ?? 0) >= off ? A.ply ?? null : null;
    // le journal : chaque coup du cours que tu avais à trouver dans cette partie, jusqu'à la sortie
    { const g = new Chess(), evs: Ev[] = [];
      for (let i = 0; i < n; i++) { const e = BOOK[side][fenKey(g.fen())]; if (!e) break;
        if (i >= off && isMine(i) && e.user.size) { const ok = e.user.has(ucis[i]); evs.push({ id: evId(t), t, k: fenKey(g.fen()), uci: ok ? ucis[i] : [...e.user][0], r: ok ? 2 : 0, src: 'arena', ref: gid }); if (!ok) break; }
        if (!tryMove(g, sans[i])) break; }
      void logEvents(evs); }
    const rec: ArenaRec = { t, sys: sysId, mode, w: Math.round(final), verdict: V.label, dev, errs: faults.length, moves: ucis.slice(), ...(from ? { g: from.id } : {}) };
    if (!line) { store.state.arena = [rec, ...(store.state.arena ?? [])].slice(0, KEEP); save(); } else markActive();
    if (dead) return;
    busy = false;
    const num = (i: number) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}`;
    // ce qui a compté, trois lignes au plus : la sortie du cours, puis tes coups les plus chers (une faute se rejoue en la touchant)
    const rows: string[] = [], bad = (s: string) => `<span class="cls c-${s}"><i>${s === 'blunder' ? '??' : s === 'mistake' ? '?' : '?!'}</i></span>`, pc = (w: number) => Math.round(w);
    const rowOf = (href: string, badge: string, head: string, small: string, right = '') => `<${href ? `a href="${href}"` : 'div'}>${badge}<span><b>${head}</b><small>${small}</small></span>${right}${href ? icon('chev', 'chev') : '<span></span>'}</${href ? 'a' : 'div'}>`, book = `<span class="cls c-book"><i>${icon('book')}</i></span>`;
    if (dev != null) { const br = A.branches?.[0];
      rows.push(rowOf(br ? lineUrl(br, 'explore') : back, book, `${num(A.ply ?? 0)}${esc(A.played)}`, `Ton cours joue ${(A.expected ?? []).map(e => esc(e.san)).join(' ou ')}`)); }
    else if (A.status === 'gap' && !line) rows.push(rowOf('', book, `${num(A.ply ?? 0)}${esc(A.played)}`, 'Il sort de ton cours'));
    const cost = (i: number) => wp(i) - wp(i + 1), top = sans.map((_, i) => i).filter(i => i >= off && isMine(i) && cost(i) >= 5).sort((a, b) => cost(b) - cost(a)).slice(0, 3 - rows.length).sort((a, b) => a - b);
    for (const i of top) { const ft = faults.find(f => f.ply === i), bm = at(i).best ? tryMove(new Chess(fens[i]), uciToObj(at(i).best!)) : null;
      rows.push(rowOf(ft ? loopUrl({ ids: [ft.id] }, back) : '', bad(cost(i) >= 20 ? 'blunder' : cost(i) >= 10 ? 'mistake' : 'inacc'), `${num(i)}${esc(sans[i])}`, bm ? `Il fallait ${esc(bm.san)}` : '', `<span class="chg">${pc(wp(i))} %${icon('arrow')}<b class="down">${pc(wp(i + 1))} %</b></span>`)); }
    if (V.cls === 'W') SFX.done();
    // de quoi se comparer : la vraie partie qu'on vient de rejouer, sinon ta moyenne en partie dans cette ouverture, au même moment
    const past = store.games.filter(g => { const id = refBranch(g, BR); return !!id && fam.ids.includes(BR[id].sys.id) && inOpening(g, BR); }).map(g => openingWp(g, n)).filter((w): w is number => w != null);
    const then = from ? openingWp(from, n) : null, cmp = line ? `Au bout de la ligne, tu étais à ${Math.round(wp(off))} %.` : then != null ? sans.every((m, i) => m === from!.sans[i]) ? `Les mêmes coups que contre ${esc(from!.opp)} : essaie autre chose.` : `Contre ${esc(from!.opp)}, tu étais à ${then} %.` : past.length >= 3 ? `En partie, tu sors de cette ouverture à ${Math.round(past.reduce((a, b) => a + b, 0) / past.length)} % en moyenne.` : '';
    setHead(line ? 'La suite' : title, line ? title : 'Fin de l\'ouverture');
    say(V.cls === 'W' ? 'happy' : V.cls === 'D' ? 'talk' : 'oops', `${Math.round(final)} % pour toi : ${V.label.toLowerCase()}.`, `${game.isCheckmate() ? 'Mat sur l\'échiquier. ' : ''}${cmp}`);
    endBox.innerHTML = rows.length ? `<div class="an-k">${rows.join('')}</div>` : '';
    endBtns();
  }
  function restart() {
    lay(); over = false; round++; endBox.innerHTML = ''; $('.trainer', root).classList.remove('fin'); btns(); paint(); start();
  }
  const intro = () => (line ? `${line.bilan ? `${esc(line.bilan)} ` : ''}Dix coups contre ton niveau, sans aide.` : from ? `Il joue comme ${esc(from.opp)}, tant que tu joues comme ce jour-là. Trouve mieux.` : `${ARENA_MOVES} coups contre ton niveau, sans aide. Le verdict tombe à la fin.`);
  function start() {
    sub(); looks = []; look();
    say('idle', line ? 'La partie continue.' : side === 'w' ? 'À toi de jouer.' : 'Il commence.', intro());
    if (!line && side === 'w') { busy = false; return; }
    void opponent();
  }
  lay(); paint(); btns(); start();
  return () => { dead = true; board.destroy(); };
}

