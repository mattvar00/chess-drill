/**
 * Le film d'une partie, en une douzaine de secondes : les coups défilent pendant que la courbe de tes chances se dessine, tout ralentit
 * sur le moment qui a compté (le coup, la réponse), puis on rembobine et c'est à toi : l'échiquier du film devient jouable. Trouvé ou
 * montré, le bon coup referme le film.
 *
 * Tout est une fonction du temps : `scenario` calcule une fois les trajectoires (pièces, chances, caméra, textes), `draw(t)` peint
 * l'instant `t`. Passer, revoir ou tester le film revient à choisir `t`.
 */
import { figs, rich } from '../ui/notation';
import { isTurning, settled } from './morph';
import { Chess, tryMove, type Move } from '../core/chess';
import { replay } from '../core/analysis';
import { momentOf, type Moment } from '../core/debrief';
import { myWp } from '../core/stats';
import { plyTimes } from '../core/clock';
import type { Fault } from '../core/analysis';
import type { Color, Game } from '../core/types';
import { fits } from '../core/early';
import { reasonOf } from '../core/reason';
import { inReach, isQuestion, posKey, type Pos } from '../core/loop';
import { Board, pieceImg } from '../ui/board';
import { $, esc } from '../ui/dom';
import { fullGame } from './api';
import { winLost } from './convert';
import { sceneOf, why } from './debrief';
import { gameUrl, reviewTitle, retryFault } from './games';
import { myElo, record } from './loop';
import { store } from './store';
import { redirect } from './nav';

/** Une valeur qui va de `a` à `b` entre deux instants. */
interface Seg<T> { t0: number; t1: number; a: T; b: T }
interface Piece { el?: HTMLImageElement; kind: string; at: string; seg: Seg<string>[]; fade: Seg<number>[]; kinds: { t: number; kind: string }[] }
interface Cue { t: number; head: string; text: string }
interface Film { end: number; pieces: Piece[]; wp: Seg<number>[]; x: Seg<number>[]; zoom: Seg<number>[]; focus: Seg<string>[]; hot: { t0: number; t1: number; sq: string[]; cls: string }[]; badge: { t0: number; t1: number; sq: string; text: string; cls: string }[]; cues: Cue[]; hit: number; /** L'instant de la question : tout est rembobiné, tu cherches. Infini quand il n'y a rien à chercher. */ ask: number; /** Dernier demi-coup montré par la courbe : un peu après le moment, pour qu'il ne soit jamais tassé à gauche. */ last: number }

const ease = (k: number) => (k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2), clamp = (v: number) => Math.max(0, Math.min(1, v));
/** La valeur à l'instant `t` : celle du dernier passage commencé. */
function at(S: Seg<number>[], t: number, rest: number): number { let v = rest; for (const s of S) { if (t < s.t0) break; v = s.a + (s.b - s.a) * ease(clamp((t - s.t0) / Math.max(1, s.t1 - s.t0))); } return v; }
const xy = (q: string, me: Color): [number, number] => { const f = q.charCodeAt(0) - 97, r = +q[1] - 1; return me === 'w' ? [f, 7 - r] : [7 - f, r]; };

/** Le moment du film : là où un gain t'a échappé (c'est aussi là que « Finis-la » reprend), sinon le coup le plus cher de la partie. */
function momentIn(g: Game): Moment | null {
  const p = winLost(g), w = myWp(g); if (p == null || !w || p + 1 >= w.length) return momentOf(g);
  return { ply: p, mine: true, before: Math.round(w[p]), after: Math.round(w[p + 1]), secs: plyTimes(g.clocks, g.tcs, g.sans.length)[p] };
}

/** Un coup raté joué en 10 s ou moins alors qu'il restait plus de 3 minutes : on dit combien. */
function hurried(g: Game, m: Moment): string {
  const c = /^(\d+):(\d+):([\d.]+)/.exec(g.clocks[m.ply] ?? ''), left = c ? +c[1] * 60 + +c[2] : 0;
  return m.secs != null && m.secs <= 10.5 && left >= 3 ? `. Il te restait ${left} min` : '';
}

/** Une faute d'ouverture racontée comme le moment de sa partie : le film s'arrête là, même si la partie a basculé ailleurs. */
export const slipMoment = (g: Game, f: Fault): Moment => ({ ply: f.ply, mine: true, before: Math.round(f.played.wp_before), after: Math.round(f.played.wp_after), secs: plyTimes(g.clocks, g.tcs, g.sans.length)[f.ply] });
function scenario(g: Game, m0?: Moment): Film | null {
  const w = myWp(g); if (!w) return null;
  const { fens, moves } = replay(g.sans), m = m0 ?? momentIn(g), all = Math.min(moves.length, w.length - 1), n = m ? Math.min(all, Math.max(m0 ? 30 : 0, Math.ceil(m.ply * 1.35) + 4)) : all, stop = m ? m.ply : all, S = m ? sceneOf(g, m, fens[m.ply]) : null;
  const F: Film = { end: 0, pieces: [], wp: [], x: [], zoom: [], focus: [], hot: [], badge: [], cues: [], hit: Infinity, ask: Infinity, last: n };
  const on = new Map<string, Piece>(), c = new Chess();
  for (const row of c.board()) for (const p of row) if (p) { const x: Piece = { kind: p.color + p.type, at: p.square, seg: [], fade: [], kinds: [] }; F.pieces.push(x); on.set(p.square, x); }
  /** Joue un coup : la pièce part à `t`, arrive à `t + d` ; la prise s'efface à l'arrivée. Renvoie de quoi le défaire. */
  const move = (mv: Move, t: number, d: number) => {
    const p = on.get(mv.from)!, undo: (() => void)[] = [], cap = mv.captured ? (mv.flags.includes('e') ? mv.to[0] + mv.from[1] : mv.to) : null;
    const go = (q: Piece, a: string, b: string) => { q.seg.push({ t0: t, t1: t + d, a, b }); on.delete(a); on.set(b, q); undo.push(() => { on.delete(b); on.set(a, q); }); };
    if (cap) { const q = on.get(cap)!; q.fade.push({ t0: t + d * .55, t1: t + d, a: 1, b: 0 }); on.delete(cap); undo.unshift(() => on.set(cap, q)); }
    go(p, mv.from, mv.to);
    if (/[kq]/.test(mv.flags)) { const r = mv.color === 'w' ? '1' : '8', k = mv.flags.includes('k'); go(on.get((k ? 'h' : 'a') + r)!, (k ? 'h' : 'a') + r, (k ? 'f' : 'd') + r); }
    if (mv.promotion) p.kinds.push({ t: t + d, kind: mv.color + mv.promotion });
    return { mv, cap, back: undo };
  };
  const rewind = (x: ReturnType<typeof move>, t: number, d: number) => { const p = on.get(x.mv.to)!; p.seg.push({ t0: t, t1: t + d, a: x.mv.to, b: x.mv.from }); if (x.mv.promotion) p.kinds.push({ t, kind: x.mv.color + 'p' }); [...x.back].reverse().forEach(f => f()); if (x.cap) on.get(x.cap)!.fade.push({ t0: t, t1: t + d * .6, a: 0, b: 1 }); };
  // 1. la partie défile : posée au départ, rapide au milieu, elle ralentit en arrivant sur le moment
  let t = 500; const pace = (i: number) => { const a = clamp(i / 6), b = clamp((stop - 1 - i) / 6); return 1 + 2.4 * (1 - a) ** 2 + 2.4 * (1 - b) ** 2; };
  let sum = 0; for (let i = 0; i < stop; i++) sum += pace(i); const unit = Math.min(150, Math.max(24, 4600 / Math.max(1, sum)));
  const [, sub] = reviewTitle(g.id), op = sub.split(', ').slice(2).join(', ');
  F.cues.push({ t: 0, head: op || 'Ta partie', text: `Contre ${esc(g.opp)}` });
  for (let i = 0; i < stop; i++) { const d = unit * pace(i); move(moves[i], t, d); F.wp.push({ t0: t, t1: t + d, a: w[i], b: w[i + 1] }); F.x.push({ t0: t, t1: t + d, a: i / n, b: (i + 1) / n });
    if (i % 2 === 0 && i >= 12) F.cues.push({ t, head: `Coup ${i / 2 + 1}`, text: op }); t += d; }
  if (!m || !S) { F.cues.push({ t, head: why(g, m, fens, moves), text: '' }); F.end = t + 700; return F; }
  // 2. le moment : la caméra s'approche, le coup part lentement, les chances s'effondrent (ou s'envolent si l'erreur est la sienne)
  const num = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}${esc(san)}`, bad = m.mine, fault = bad ? store.faults.find(f => f.id === `${g.id}:${m.ply}`) ?? retryFault(g.id, m.ply) : null, R = fault && reasonOf(fault), up = (t: string) => esc(t.charAt(0).toUpperCase() + t.slice(1));
  F.focus.push({ t0: t, t1: t, a: S.played.to, b: S.played.to }); F.zoom.push({ t0: t, t1: t + 900, a: 1, b: 1.42 }); t += 650;
  F.cues.push({ t, head: num(m.ply, S.played.san), text: m.mine ? 'Tu joues…' : `${esc(g.opp)} joue…` });
  const p1 = move(S.played, t, 850); F.hot.push({ t0: t, t1: Infinity, sq: [S.played.from, S.played.to], cls: 'last' }); t += 850;
  F.hit = t; F.badge.push({ t0: t, t1: Infinity, sq: S.played.to, text: '??', cls: 'blunder' });
  F.wp.push({ t0: t, t1: t + 900, a: w[m.ply], b: w[m.ply + 1] }); F.x.push({ t0: t, t1: t + 900, a: m.ply / n, b: (m.ply + 1) / n });
  F.cues.push({ t: t + 80, head: bad ? why(g, m, fens, moves) : 'Il se trompe', text: num(m.ply, S.played.san) + (m.mine && m.secs != null ? `, joué en ${Math.round(m.secs)} s${hurried(g, m)}` : '') }); t += 1500;
  // 3. la réponse qui le punit
  let p2: ReturnType<typeof move> | null = null;
  if (S.reply) { F.hot[F.hot.length - 1].t1 = t; F.badge[0].t1 = t; p2 = move(S.reply, t, 700); F.focus.push({ t0: t - 200, t1: t + 600, a: S.played.to, b: S.reply.to }); F.hot.push({ t0: t, t1: Infinity, sq: [S.reply.from, S.reply.to], cls: 'last' });
    F.cues.push({ t, head: num(m.ply + 1, S.reply.san), text: m.mine ? (R?.you ? up(R.you) : 'Et c\'est puni.') : 'Et tu en profites.' }); t += 700 + 900; }
  // 4. on rembobine, et le bon coup apparaît : les chances remontent
  if (S.best && m.mine) {
    F.hot[F.hot.length - 1].t1 = t; F.badge[0].t1 = Math.min(F.badge[0].t1, t); if (p2) rewind(p2, t, 380); rewind(p1, t + (p2 ? 320 : 0), 380); F.cues.push({ t, head: 'On rembobine', text: '' });
    F.wp.push({ t0: t, t1: t + 700, a: w[m.ply + 1], b: w[m.ply] }); F.x.push({ t0: t, t1: t + 700, a: (m.ply + 1) / n, b: m.ply / n }); t += 1000;
    F.zoom.push({ t0: t - 900, t1: t - 100, a: 1.42, b: 1 }); F.ask = t; F.cues.push({ t, head: 'À toi de jouer', text: `Bouge une pièce : trouve mieux que ${num(m.ply, S.played.san)}.` }); t += 1;
    move(S.best, t, 750); F.hot.push({ t0: t, t1: Infinity, sq: [S.best.from, S.best.to], cls: 'good' });
    F.cues.push({ t, head: `Il fallait ${esc(S.best.san)}`, text: R?.best ? up(R.best) : `Tu restais à ${Math.round(w[m.ply])} %.` }); F.badge.push({ t0: t + 750, t1: Infinity, sq: S.best.to, text: '!', cls: 'best' }); t += 1450;
  } else { F.zoom.push({ t0: t, t1: t + 700, a: 1.42, b: 1 }); t += 700; }
  F.end = t; return F;
}

/** Monte la scène d'un film dans `root` et renvoie de quoi peindre un instant. Sert au plein écran comme à la carte de l'accueil. */
let uid = 0;   // plusieurs films peuvent être à l'écran : chacun découpe sa propre courbe
function stage(root: HTMLElement, g: Game, F: Film, w: number[], m0?: Moment): (t: number) => void {
    const me = g.color, m = m0 ?? momentIn(g), n = F.last, y = (v: number) => 6 + (100 - v) * .88, cid = `flc${++uid}`, line = w.slice(0, n + 1).map((v, i) => `${(100 * i / n).toFixed(2)},${y(v).toFixed(2)}`).join(' L');
  root.innerHTML = `<div class="fl-view"><div class="fl-cam" id="cam"><div class="fl-hot" id="hot"></div><div class="fl-ps" id="ps"></div><div class="fl-dim" id="dim"></div></div></div>
      <div class="fl-say"><b class="fl-n" id="pct"></b><div class="fl-t" id="cue" aria-live="polite"></div></div>
      <div class="fl-cv" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="flg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset=".5" stop-color="var(--ok)"/><stop offset=".5" stop-color="var(--bad)"/></linearGradient><clipPath id="${cid}"><rect id="clip" x="0" y="-10" width="0" height="120"/></clipPath></defs>
        <line x1="0" y1="50" x2="100" y2="50" class="fl-mid" vector-effect="non-scaling-stroke"/><path class="fl-ghost" d="M${line}" vector-effect="non-scaling-stroke"/><g clip-path="url(#${cid})"><path d="M0,50 L${line} L100,50 Z" fill="url(#flg)" opacity=".22"/><path class="fl-line" d="M${line}" vector-effect="non-scaling-stroke"/></g></svg><i id="dot"></i></div>`;
    const cam = $('#cam', root), ps = $('#ps', root), hot = $('#hot', root), dim = $('#dim', root), pct = $('#pct', root), cue = $('#cue', root), clip = root.querySelector<SVGRectElement>('#clip')!, dot = $('#dot', root);
    for (const p of F.pieces) { const e = document.createElement('img'); e.src = pieceImg(p.kind); e.alt = ''; ps.appendChild(e); p.el = e; }
    let hotKey = '', cueKey = -1;
    const draw = (t: number) => {
      for (const p of F.pieces) {
        let q = p.at, a = q, k = 1; for (const s of p.seg) { if (t < s.t0) break; a = s.a; q = s.b; k = ease(clamp((t - s.t0) / Math.max(1, s.t1 - s.t0))); }
        const [x1, y1] = xy(a, me), [x2, y2] = xy(q, me), o = at(p.fade, t, 1); let kind = p.kind; for (const c of p.kinds) if (t >= c.t) kind = c.kind;
        p.el!.style.transform = `translate3d(${(x1 + (x2 - x1) * k) * 100}%,${(y1 + (y2 - y1) * k) * 100}%,0) scale(${.6 + .4 * o})`; p.el!.style.opacity = String(o); p.el!.style.zIndex = k < 1 ? '2' : ''; if (p.el!.dataset.k !== kind) { p.el!.dataset.k = kind; p.el!.src = pieceImg(kind); }
      }
      const v = at(F.wp, t, w[0]), x = at(F.x, t, 0), z = at(F.zoom, t, 1), hit = t - F.hit, shake = hit > 0 && hit < 420 && m?.mine ? Math.sin(hit / 22) * 5 * (1 - hit / 420) : 0;
      pct.innerHTML = `${Math.round(v)}<small>%</small>`; pct.className = `fl-n ${v > 57 ? 'up' : v < 43 ? 'down' : ''}`; clip.setAttribute('width', String(100 * x)); dot.style.left = `${100 * x}%`; dot.style.top = `${y(v)}%`;
      // la caméra vise une case : l'échiquier grandit autour d'elle, le reste s'assombrit
      let fx = .5, fy = .5;   // 0 à 1 : le bord de l'échiquier reste au bord de l'écran
      for (const f of F.focus) { if (t < f.t0) break; const [x1, y1] = xy(f.a, me), [x2, y2] = xy(f.b, me), k = ease(clamp((t - f.t0) / Math.max(1, f.t1 - f.t0))); fx = (x1 + (x2 - x1) * k) / 7; fy = (y1 + (y2 - y1) * k) / 7; }
      dim.style.setProperty('--fx', `${(fx * 7 + .5) * 12.5}%`); dim.style.setProperty('--fy', `${(fy * 7 + .5) * 12.5}%`);
      cam.style.transform = `translate(calc(${fx * (1 - z) * 100}% + ${shake}px),${fy * (1 - z) * 100}%) scale(${z})`; dim.style.opacity = String(clamp((z - 1) / .42) * .8);
      const H = F.hot.filter(h => t >= h.t0 && t < h.t1), B = F.badge.filter(b => t >= b.t0 && t < b.t1), key = H.map(h => h.t0).join() + '|' + B.map(b => b.t0).join();
      if (key !== hotKey) { hotKey = key; const place = (q: string) => { const [a, b] = xy(q, me); return `left:${a * 12.5}%;top:${b * 12.5}%`; }; hot.innerHTML = H.flatMap(h => h.sq.map(q => `<i class="${h.cls}" style="${place(q)}"></i>`)).join(''); cam.querySelectorAll('.fl-b').forEach(e => e.remove()); for (const b of B) cam.insertAdjacentHTML('beforeend', `<span class="fl-b" style="${place(b.sq)}"><span class="mvb mvb-${b.cls}">${b.text}</span></span>`); }
      let k = 0; while (k + 1 < F.cues.length && F.cues[k + 1].t <= t) k++; if (k !== cueKey) { cueKey = k; const c = F.cues[k]; cue.innerHTML = figs(`<b>${c.head}</b><span>${c.text}</span>`); if (t > F.hit - 1000) { cue.classList.remove('in'); void cue.offsetWidth; cue.classList.add('in'); } }
    };
    return draw;
}
const SEEN = 'cd_film', played = new Map<string, number>();
const seen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN) ?? '[]') as string[]; } catch { return []; } };
export const markSeen = (id: string) => { try { localStorage.setItem(SEEN, JSON.stringify([id, ...seen().filter(x => x !== id)].slice(0, 50))); } catch { /* stockage indisponible : le film se rejouera */ } };
const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const keyOf = (g: Game, m0?: Moment) => m0 ? `${g.id}:${m0.ply}` : g.id;

/** La question du film : ta faute, si le bon coup est à ta portée et s'il y a vraiment quelque chose à trouver. */
function questionOf(g: Game, m0?: Moment): Pos | null {
  const m = m0 ?? momentIn(g); if (!m?.mine) return null; const f = store.faults.find(x => x.id === `${g.id}:${m.ply}`) ?? retryFault(g.id, m.ply);
  return f && isQuestion(f) && inReach(f.lv, myElo()) ? { f, k: 'toi' } : null;
}
const answered = (q: Pos | null) => !!q && !!store.state.fault[posKey(q)]?.reps;

/**
 * Le film dans la carte de l'accueil. Il se joue tout seul pour une partie jamais vue, une seule fois, et s'arrête sur la question ;
 * toucher la carte l'ouvre en grand, où l'on joue. Une fois la réponse donnée, la carte reste sur le bon coup. Il attend d'être à
 * l'écran, se met en pause quand on fait défiler ou qu'on quitte l'app, et reprend où il en était si l'accueil se redessine.
 */
export function playInline(el: HTMLElement, id: string, slip?: { g: Game; m: Moment }): void {
  const drop = () => el.closest('.poster')?.remove();   // hors ligne, sans évaluations : pas de carte vide
  void (slip ? Promise.resolve(slip.g) : fullGame(id)).then(async g => {
    const F = g && scenario(g, slip?.m), w = g && myWp(g); if (!g || !F || !w) { drop(); return; } if (!el.isConnected) return;
    const q = questionOf(g, slip?.m), stop = q && !answered(q) ? F.ask : F.end, draw = stage(el, g, F, w, slip?.m), end = () => { draw(Math.min(stop, F.end)); el.classList.add('over');
      if (stop < F.end) $('#cue', el).innerHTML = `<b>À toi de jouer</b><span>Trouve mieux que ${rich(q!.f.played.san)}.</span><em class="fl-go">Jouer</em>`; };
    if (calm() || (seen().includes(id) && !played.has(id))) { end(); return; }
    let t = played.get(id) ?? -500, prev = 0, visible = false; draw(Math.max(0, Math.min(t, stop)));
    await Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => 0)));
    const eye = new IntersectionObserver(e => { visible = e[e.length - 1].intersectionRatio >= .6; }, { threshold: [0, .6, 1] }); eye.observe(el);
    const loop = (now: number) => {
      if (!el.isConnected) { eye.disconnect(); return; }
      if (visible && !isTurning()) t += Math.min(60, prev ? now - prev : 0); prev = now; played.set(id, t);   // un onglet caché ne reçoit plus d'images : le film s'arrête de lui-même
      if (t >= Math.min(stop, F.end)) { eye.disconnect(); markSeen(id); end(); return; }
      draw(Math.max(0, t)); requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }).catch(drop);
}

/**
 * Le film et sa question, dans un écran qui a une scène et une rangée de boutons (une carte du débrief, le plein écran). Déjà vu, il
 * reprend à la question, ou au bon coup si tu y as répondu. Toucher l'échiquier pendant le film mène à la question ; à la fin, il rejoue.
 */
function player(el: HTMLElement, acts: HTMLElement, g: Game, F: Film, w: number[], back: string, m0?: Moment): { run: (on: boolean) => void; at: (t: number) => void; stop: () => void } {
  const key = keyOf(g, m0), q = questionOf(g, m0), draw = stage(el, g, F, w, m0), view = $('.fl-view', el), win = !m0 && momentIn(g)?.mine && winLost(g) != null;
  let done = !q || answered(q), t = calm() || seen().includes(key) ? (done ? F.end : F.ask) : 0, prev = 0, on = false, busy = false, board: Board | null = null, tries = 0, touched = done;
  const came = q?.f.ply ? replay(g.sans).moves[q.f.ply - 1] ?? null : null;   // le coup adverse qui mène à la question
  const cue = (head: string, text: string) => { const c = $('#cue', el); c.innerHTML = figs(`<b>${head}</b><span>${text}</span>`); c.classList.remove('in'); void c.offsetWidth; c.classList.add('in'); };
  const buttons = () => { acts.innerHTML = `<a class="btn" href="${gameUrl(g.id, undefined, back)}">L'analyse</a>${!done ? '<button class="btn" type="button" data-show>Voir le coup</button>' : win ? `<a class="btn pri" href="#/conclure?g=${encodeURIComponent(g.id)}&r=${encodeURIComponent(back)}">Finis-la</a>` : ''}`;
    acts.querySelector<HTMLButtonElement>('[data-show]')?.addEventListener('click', () => { if (!q) return; record(q, q.f.fen, q.f.best.uci, 'fail', tries); done = true; close(); t = F.ask; buttons(); run(true); }); };
  const close = () => { board?.destroy(); view.querySelector('.fl-play')?.remove(); board = null; };
  /** L'échiquier de la question, posé sur la scène : même taille, mêmes pièces, et il se joue. */
  const open = () => { if (board || !q) return; markSeen(key); played.set(key, F.ask); const f = q.f, c = new Chess(f.fen), b = document.createElement('div'); b.className = 'fl-play'; view.appendChild(b); tries = 0;
    board = new Board(b, { movable: () => done ? null : f.side, onDead: (_, s) => { if (s) cue('À toi de jouer', `Tu as les ${s === 'w' ? 'Blancs' : 'Noirs'}.`); }, onMove: x => { tries++; const u = x.from + x.to + (x.promotion ?? '');
      if (!fits(f, u) && !x.san.includes('#')) { board!.set(c, f.side, came); board!.refuse(x); cue(u.slice(0, 4) === f.played.uci.slice(0, 4) ? `${esc(x.san)}, encore ?` : `Pas ${esc(x.san)}`, u.slice(0, 4) === f.played.uci.slice(0, 4) ? 'C\'est le coup de la partie.' : 'Échecs, prises, menaces.'); return; }
      done = true; const l = tryMove(c, x.san); board!.set(c, f.side, l, true); board!.cheer(x.to); record(q, f.fen, f.best.uci, tries === 1 ? 'good' : 'ok', tries);
      cue(`${esc(x.san)}${u === f.best.uci ? ' !' : ''}`, u === f.best.uci || x.san.includes('#') ? reasonOf(f)?.best ? `Trouvé : ${esc(reasonOf(f)!.best)}` : `Trouvé. Tu restais à ${Math.round(f.played.wp_before)} %.` : `Aussi bon que ${esc(f.best.san)}.`); t = F.end; el.classList.add('over'); buttons(); } });
    board.set(c, f.side, came); };
  const limit = () => done ? F.end : F.ask;
  const paint = () => { draw(t); el.classList.toggle('over', t >= F.end); if (!done && t >= F.ask) open(); };
  const loop = (now: number) => { if (!on || !el.isConnected) { busy = false; return; } t = Math.min(limit(), t + Math.min(60, prev ? now - prev : 0)); prev = now; paint();
    if (t >= limit()) { busy = false; markSeen(key); played.set(key, F.end); return; } requestAnimationFrame(loop); };
  const run = (v: boolean) => { on = v; if (!v || busy || board || t >= limit()) return; busy = true; prev = 0; settled(() => requestAnimationFrame(loop)); };
  // l'appui qui trouve le coup ne doit pas relancer le film : on regarde où on en était quand le doigt s'est posé
  el.addEventListener('pointerdown', () => { touched = done; }, { capture: true });
  el.addEventListener('click', e => { if ((done && !touched) || ((e.target as HTMLElement).closest('.fl-play') && !done)) return; if (!done) { if (t < F.ask) { t = F.ask; paint(); } return; }
    const over = t >= F.end; close(); t = over ? 0 : F.end; paint(); if (over) run(true); });
  buttons(); paint();
  return { run, at: x => { on = false; close(); t = x; draw(t); el.classList.toggle('over', t >= F.end); }, stop: () => { on = false; close(); } };
}
/** Le film d'une partie dans une carte du débrief. Renvoie de quoi le lancer quand la carte arrive à l'écran, ou null sans ses évaluations. */
export function filmCard(card: HTMLElement, g: Game, head: string, back: string, m0?: Moment): ((on: boolean) => void) | null {
  const F = m0 || g.ev?.length ? scenario(g, m0) : null, w = myWp(g); if (!F || !w) return null;
  card.innerHTML = `${head}<div class="fl-stage"></div><div class="actions"></div>`;
  return player($('.fl-stage', card), $('.actions', card), g, F, w, back, m0).run;
}
export function mountFilm(root: HTMLElement, id: string, back: string): () => void {
  let dead = false, P: ReturnType<typeof player> | null = null;
  root.innerHTML = '<p class="status">Chargement de la partie…</p>';
  void fullGame(id).then(g => {
    if (dead) return; const F = g && scenario(g), w = g && myWp(g);
    if (!g || !F || !w) { redirect(gameUrl(id, undefined, back)); return; }
    root.innerHTML = '<div class="film" id="film"><div class="fl-stage" id="stage"></div><div class="fl-end"><div class="actions" id="acts"></div></div></div>';
    const film = $('#film', root); P = player($('#stage', root), $('#acts', root), g, F, w, location.hash);   // l'analyse et « Finis-la » reviennent au film
    // pour les tests : peindre un instant précis
    (film as unknown as { film: unknown }).film = { end: F.end, hit: F.hit, ask: F.ask, draw: (t: number) => P?.at(t) };
    void Promise.all([...film.querySelectorAll('img')].map(i => i.decode().catch(() => 0))).then(() => { if (!dead) P?.run(true); });
  }).catch(() => { if (!dead) redirect(gameUrl(id, undefined, back)); });
  return () => { dead = true; P?.stop(); };
}
