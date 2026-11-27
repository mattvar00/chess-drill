/**
 * Arena : une partie d'ouverture jouée jusqu'au 25e coup contre les coups réels des joueurs 1800-2200 de Lichess
 * (blitz et rapide). Hors de la base, Stockfish prend le relais. Aucune aide pendant la partie.
 * À la fin, le moteur relit la partie : verdict sur la position finale, le moment où tu as quitté ton cours,
 * et tes plus grosses erreurs, qui partent dans Fautes comme celles de tes vraies parties.
 */
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { analyseGame } from '../core/book';
import { buildFault, FAULT_LOSS, type Fault, type RawEval } from '../core/analysis';
import { winPct } from '../core/winpct';
import type { Color } from '../core/types';
import { mainEngine, type EngineResult } from '../engine/stockfish';
import { Board } from '../ui/board';
import { coachSay, type Mood } from '../ui/coach';
import { $, esc, icon } from '../ui/dom';
import { SFX } from '../ui/sound';
import { BOOK, BR, REP, addFaults, logEvents, save, store } from './store';
import { evId, type Ev } from '../core/journal';
import { maiaLoad, maiaMoves, pickMaia } from '../engine/maia';
import { lineUrl } from './session';

export type ArenaMode = 'r' | 'p';
export interface ArenaRec { t: number; sys: string; mode: ArenaMode; w: number; verdict: string; dev: number | null; errs: number; moves: string[] }

export const ARENA_MOVES = 25;
const MIN_GAMES = 10, OPP_DEPTH = 12, OPP_TIME = 700, REVIEW_DEPTH = 11, REVIEW_TIME = 300, KEEP = 60, SHOWN = 3;

export const arenaUrl = (sys: string, mode?: ArenaMode) => `#/arena/${sys}${mode ? `?m=${mode}` : ''}`;
export const arenaHistory = (sys?: string): ArenaRec[] => (store.state.arena ?? []).filter(r => !sys || r.sys === sys).sort((a, b) => b.t - a.t);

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
const raw = (e: EngineResult): RawEval => ({ cp: e.cp, mate: e.mate, best: e.best, pv: e.pv.length ? e.pv : [e.best].filter((u): u is string => !!u) });

export function mountArena(root: HTMLElement, sysId: string, mode: ArenaMode | null, setSub: (t: string) => void): () => void {
  const S = sysOf(sysId);
  if (!S) { location.replace('#/rep'); return () => { /* rien */ }; }
  const side: Color = S.side, back = `#/o/${sysId}`;

  if (!mode) {   // le choix de l'adversaire, une seule fois avant la partie
    setSub('Une partie contre ton niveau');
    root.innerHTML = `<section class="arena-start">
      ${coachSay('talk', `<p class="lead">Une partie jusqu'au ${ARENA_MOVES}ᵉ coup, contre les coups des joueurs 1800-2200 de Lichess.</p><p class="why">Pas d'aide pendant la partie : joue ce que tu as appris. À la fin, le moteur donne son verdict et te montre où ça s'est joué.</p>`)}
      <a class="arena-choice pri" href="${arenaUrl(sysId, 'r')}"><b>Réaliste</b><small>Ses coups sont tirés au sort selon leur fréquence : chaque partie est différente.</small></a>
      <a class="arena-choice" href="${arenaUrl(sysId, 'p')}"><b>Prévisible</b><small>Il joue toujours le coup le plus fréquent à ton niveau.</small></a>
    </section>`;
    return () => { /* rien à nettoyer */ };
  }

  root.innerHTML = `<div class="trainer cours"><div class="tboard"><div id="board"></div></div>
    <div class="tside"><div class="tmain"><div class="coach ctop" id="coach" aria-live="polite"></div><div class="actions" id="actions"></div><div id="arenaEnd"></div></div></div></div>`;
  $('.trainer', root).insertBefore($('#coach', root), $('.tboard', root));
  const coach = $('#coach', root), actions = $('#actions', root), endBox = $('#arenaEnd', root);
  const say = (mood: Mood, head: string, text = '') => { coach.innerHTML = coachSay(mood, `<p class="lead">${head}</p>${text ? `<p class="why">${text}</p>` : ''}`); };

  let game = new Chess(), last: Move | null = null, busy = true, over = false, dead = false, fromBook = 0, fromMaia = 0, fromEngine = 0;
  const ucis: string[] = [];
  const board = new Board($('#board', root), { movable: () => (busy || over ? null : side), onMove: m => { void mine(m); } });
  const paint = (anim = false) => board.set(game, side, last, anim);
  const moveNo = () => Math.floor(game.history().length / 2) + 1;
  const done = () => game.isGameOver() || game.history().length >= ARENA_MOVES * 2;
  const sub = () => setSub(`${mode === 'r' ? 'Réaliste' : 'Prévisible'} · coup ${Math.min(moveNo(), ARENA_MOVES)} sur ${ARENA_MOVES}`);
  const btns = () => {
    actions.innerHTML = over ? '' : `<button class="btn" id="aStop">${icon('close')}Arrêter la partie</button>`;
    actions.querySelector('#aStop')?.addEventListener('click', () => { if (!over && !busy) void finish(); });
  };

  /** D'où venaient ses coups : la base Lichess, Maia (qui imite un humain), ou le moteur en dernier recours. */
  const srcLine = () => [fromBook ? `${fromBook} de la base Lichess` : '', fromMaia ? `${fromMaia} de Maia` : '', fromEngine ? `${fromEngine} du moteur` : ''].filter(Boolean).join(', ').replace(/^/, 'Ses coups : ') + '.';
  // le niveau de l'adversaire : ton classement dans ta dernière partie
  const level = [...store.games].sort((a, b) => b.t - a.t)[0]?.myElo || 1850;
  void maiaLoad().catch(() => { /* le moteur prendra le relais */ });
  async function engineMove(): Promise<string | null> {
    try { const e = await mainEngine(); return (await e.eval(game.fen(), OPP_DEPTH, OPP_TIME, 1)).best; } catch { return null; }
  }
  /** Son coup : celui d'un joueur de ton niveau si la base en a assez, sinon celui du moteur. */
  async function opponent() {
    busy = true; sub();
    const h = await humanMoves(ucis); if (dead) return;
    let u: string | null = null, note = '';
    if (h && h.tot >= MIN_GAMES && h.moves.length) {
      const pool = mode === 'p' ? [h.moves[0]] : h.moves.filter(m => m.n >= h.tot * 0.02);
      let x = Math.random() * pool.reduce((s, m) => s + m.n, 0), pick = pool[0];
      for (const m of pool) { x -= m.n; if (x <= 0) { pick = m; break; } }
      u = castleFix(game, pick.uci); note = `${Math.round(100 * pick.n / h.tot)} % des joueurs de ton niveau jouent ce coup.`; fromBook++;
    } else {
      // plus assez de parties dans la base : Maia joue comme un humain de ton niveau ; le moteur ne sert que si Maia ne répond pas
      const mm = await maiaMoves(game.fen(), ucis, level), pick = mm ? pickMaia(mm, mode === 'p') : null; if (dead) return;
      if (pick) { u = pick.uci; note = `${h ? 'Plus assez de parties ici' : 'Base Lichess injoignable'} : Maia joue comme un joueur de ton niveau (${Math.max(1, Math.round(100 * pick.p))} % joueraient ce coup).`; fromMaia++; }
      else { u = await engineMove(); note = 'Maia ne répond pas encore : le moteur joue pour lui.'; fromEngine++; }
    }
    if (dead) return;
    const m = u ? tryMove(game, uciToObj(u)) : null;
    if (!m) { say('oops', 'Le moteur ne répond pas', 'Réessaie dans un instant : il se charge dans le téléphone la première fois.'); busy = false; return; }
    ucis.push(uciOf(m)); last = m; paint(true);
    say('idle', `Il joue ${esc(m.san)}.`, note);
    if (done()) return finish();
    busy = false; sub();
  }
  async function mine(m: Move) {
    if (busy || over) return;
    const made = tryMove(game, { from: m.from, to: m.to, promotion: m.promotion ?? 'q' }); if (!made) return;
    ucis.push(uciOf(made)); last = made; paint(true);
    if (done()) return finish();
    await new Promise(r => setTimeout(r, 250)); if (dead) return;
    await opponent();
  }

  /** La relecture : chaque position évaluée, puis le verdict, la sortie du cours et les erreurs. */
  async function finish() {
    over = true; busy = true; btns(); paint();
    const sans = game.history(), n = sans.length, t = Date.now();
    let eng; try { eng = await mainEngine(); } catch { eng = null; }
    if (!eng) { say('oops', 'Partie terminée', 'Le moteur ne démarre pas : pas de verdict cette fois.'); busy = false; return; }
    const c = new Chess(), evs: EngineResult[] = [];
    for (let i = 0; i <= n; i++) {
      say('talk', 'Partie terminée.', `Le moteur relit la partie… ${Math.round(100 * i / (n + 1))} %`);
      try { evs.push(await eng.eval(c.fen(), REVIEW_DEPTH, REVIEW_TIME, 1)); } catch { evs.push({ cp: 0, mate: null, best: null, pv: [], alt: null }); }
      if (dead) return;
      if (i < n) tryMove(c, sans[i]);
    }
    const wp = (i: number) => { const w = winPct(evs[i].cp, evs[i].mate); return side === 'w' ? w : 100 - w; };
    const final = game.isCheckmate() ? (game.turn() === side ? 0 : 100) : wp(n), V = verdictOf(final);
    const isMine = (i: number) => (i % 2 === 0) === (side === 'w');
    // tes erreurs : les coups qui t'ont coûté le plus de chances
    const f = new Chess(), fens: string[] = [], moves: Move[] = [];
    for (const s of sans) { fens.push(f.fen()); moves.push(tryMove(f, s)!); }
    const errs = sans.map((_, i) => i).filter(i => isMine(i) && wp(i) - wp(i + 1) >= FAULT_LOSS).sort((a, b) => (wp(b) - wp(b + 1)) - (wp(a) - wp(a + 1))).slice(0, SHOWN).sort((a, b) => a - b);
    const gid = `arena:${sysId}:${t}`, pseudo = { id: gid, sans, opp: 'Arena', t: Math.floor(t / 1000), res: (V.cls as 'W' | 'D' | 'L') };
    const faults: Fault[] = errs.flatMap(i => { const ft = buildFault(pseudo, i, fens[i], moves[i], raw(evs[i]), raw(evs[i + 1]), side === 'w' ? winPct(evs[i].cp, evs[i].mate) : 100 - winPct(evs[i].cp, evs[i].mate), side === 'w' ? winPct(evs[i + 1].cp, evs[i + 1].mate) : 100 - winPct(evs[i + 1].cp, evs[i + 1].mate), i ? moves[i - 1] : null); return ft ? [{ ...ft, opening: S!.sys.titre }] : []; });
    if (faults.length) await addFaults(faults);
    // la sortie du cours
    const A = analyseGame(BOOK, BR, sans, side);
    const dev = A.status === 'dev' ? A.ply ?? null : null;
    // le journal : chaque coup du cours que tu avais à trouver dans cette partie, jusqu'à la sortie
    { const g = new Chess(), evs: Ev[] = [];
      for (let i = 0; i < n; i++) { const e = BOOK[side][fenKey(g.fen())]; if (!e) break;
        if (isMine(i) && e.user.size) { const ok = e.user.has(ucis[i]); evs.push({ id: evId(t), t, k: fenKey(g.fen()), uci: ok ? ucis[i] : [...e.user][0], r: ok ? 2 : 0, src: 'arena', ref: gid }); if (!ok) break; }
        if (!tryMove(g, sans[i])) break; }
      void logEvents(evs); }
    const rec: ArenaRec = { t, sys: sysId, mode: mode!, w: Math.round(final), verdict: V.label, dev, errs: faults.length, moves: ucis.slice() };
    store.state.arena = [rec, ...(store.state.arena ?? [])].slice(0, KEEP); save();
    if (dead) return;
    busy = false;
    const num = (i: number) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}`;
    const rows: string[] = [];
    if (A.status === 'dev') {
      const exp = (A.expected ?? []).map(e => esc(e.san)).join(' ou '), br = A.branches?.[0];
      rows.push(`<a class="rowi" href="${br ? lineUrl(br, 'explore') : back}"><span class="ico">${icon('book')}</span><span class="body"><b>${num(A.ply ?? 0)}${esc(A.played)} : tu as quitté ton cours</b><small>Le cours joue ${exp}.</small></span>${icon('chev', 'chev')}</a>`);
    } else if (A.status === 'gap') rows.push(`<div class="rowi"><span class="ico">${icon('book')}</span><span class="body"><b>${num(A.ply ?? 0)}${esc(A.played)} : il a quitté ton cours</b><small>Ton cours ne prévoit pas ce coup : bon à savoir pour la suite.</small></span></div>`);
    else if (A.depth) rows.push(`<div class="rowi"><span class="ico">${icon('book')}</span><span class="body"><b>Tu as suivi ton cours jusqu'au bout</b><small>${A.depth} demi-coups sans écart.</small></span></div>`);
    for (const ft of faults) rows.push(`<a class="rowi" href="#/afaute/${encodeURIComponent(ft.id)}"><span class="ico">${icon('target')}</span><span class="body"><b>${num(ft.ply)}${esc(ft.played.san)} : ${Math.round(ft.played.wp_before - ft.played.wp_after)} points de chances perdus</b><small>Le meilleur : ${esc(ft.best.san)}. Rejoue la position.</small></span>${icon('chev', 'chev')}</a>`);
    // pas de grosse erreur mais une partie perdue : les coups où ça a glissé, petit à petit
    const slips = !faults.length && final <= 40 ? sans.map((_, i) => i).filter(i => isMine(i) && wp(i) - wp(i + 1) >= 5).sort((a, b) => (wp(b) - wp(b + 1)) - (wp(a) - wp(a + 1))).slice(0, 2).sort((a, b) => a - b) : [];
    for (const i of slips) { const bm = evs[i].best ? tryMove(new Chess(fens[i]), uciToObj(evs[i].best!)) : null;
      rows.push(`<div class="rowi"><span class="ico">${icon('target')}</span><span class="body"><b>${num(i)}${esc(sans[i])} : ${Math.round(wp(i) - wp(i + 1))} points de chances perdus</b><small>${bm ? `Le meilleur : ${esc(bm.san)}. ` : ''}Pas d'erreur énorme : la position a glissé petit à petit.</small></span></div>`); }
    if (!faults.length && !slips.length) rows.push(`<div class="rowi"><span class="ico">${icon('check')}</span><span class="body"><b>Aucune grosse erreur</b><small>Aucun de tes coups n'a perdu plus de ${FAULT_LOSS} points de chances.</small></span></div>`);
    if (V.cls === 'W') SFX.done();
    say(V.cls === 'W' ? 'happy' : V.cls === 'D' ? 'talk' : 'oops', `${V.label} : ${Math.round(final)} % de chances pour toi.`,
      `${game.isCheckmate() ? 'Mat sur l\'échiquier. ' : ''}${srcLine()}${faults.length ? ` ${faults.length > 1 ? 'Tes erreurs sont' : 'Ton erreur est'} dans Fautes.` : ''}`);
    endBox.innerHTML = `<h2 class="oh">Les moments clés</h2><div class="list">${rows.join('')}</div>
      <div class="row arena-again"><a class="btn pri" href="${arenaUrl(sysId, mode!)}" id="aAgain">${icon('restart')}Rejouer une partie</a><a class="btn" href="${back}">Retour à l'ouverture</a></div>`;
    $('#aAgain', endBox).addEventListener('click', e => { e.preventDefault(); restart(); });
  }
  function restart() {
    game = new Chess(); last = null; over = false; ucis.length = 0; fromBook = fromMaia = fromEngine = 0; endBox.innerHTML = ''; btns(); paint(); start();
  }
  function start() {
    sub();
    say('idle', side === 'w' ? 'À toi de jouer.' : 'Il commence.', 'Joue ton ouverture comme en partie : pas d\'aide jusqu\'au verdict.');
    if (side === 'w') { busy = false; return; }
    void opponent();
  }
  paint(); btns(); start();
  return () => { dead = true; board.destroy(); };
}

/** Une ligne pour la page de l'ouverture : le bouton et les dernières parties. */
export function arenaCard(sysId: string): string {
  const h = arenaHistory(sysId).slice(0, 10);
  return `<section class="arena-card"><div class="arena-txt"><b>Jouer une partie</b><small>${h.length
    ? `<span class="adots">${h.map(r => `<i class="${verdictOf(r.w).cls}" title="${esc(r.verdict)}"></i>`).join('')}</span>${h.length} ${h.length > 1 ? 'dernières parties' : 'partie'}`
    : `Contre les coups des joueurs de ton niveau, jusqu'au ${ARENA_MOVES}ᵉ coup.`}</small></div><a class="btn pri" href="${arenaUrl(sysId)}">Jouer</a></section>`;
}
