/**
 * Comprendre une ouverture : ce que je n'y comprends pas, expliqué sur mes parties, puis joué. Un seul échiquier ; la partie se raconte
 * d'abord depuis le premier coup, puis vient l'explication, puis la règle à retenir. Les leçons sont écrites une fois (scripts/lecons).
 */
import { Chess, tryMove, uciOf, type Move } from '../core/chess';
import type { Color, Game } from '../core/types';
import { BILAN, openingTally, screens, type Lesson, type Screen, type Step } from '../core/lecons';
import { Board, pieceSrc } from '../ui/board';
import { $, esc, icon } from '../ui/dom';
import { calm, swapIn } from '../ui/motion';
import { gameUrl } from './games';
import { go as goPage } from './nav';
import { openingOfGame } from './openings';
import { store } from './store';

const B = BILAN;
let all: Promise<Record<string, Lesson>> | null = null;
const lessons = () => all ??= import('../data/lecons.json').then(m => m.default as unknown as Record<string, Lesson>);

/* ---------- mes ouvertures : le bilan, et la leçon de chacune ---------- */
/** L'ouverture de chaque cours. Une partie sans cours compte dans « Autres ». */
const OF: Record<string, string> = { A1: 'Semi-Slave|1', A2: 'Semi-Slave|1', A3: 'Vieille Benoni|1', A4: "Slave d'échange|1", A5: 'Semi-Slave|1', A6: 'Londres|1', A7: 'Londres|1', F1: 'Semi-Slave|1',
  B1: 'Sveshnikov|1', B2: 'Sveshnikov|1', B8: 'Sveshnikov|1', B9: 'Sveshnikov|1', Bn2: 'Sveshnikov|1', B5: 'Rossolimo|1', B6: 'Alapin|1', B7: 'Alapin|1', B10: 'Bowdler|1', B11: 'Fermée|1', B12: 'Smith-Morra|1', B13: 'Grand Prix|1',
  C1: 'Gambit Dame refusé|0', C2: 'Albin|0', C3: 'Slave|0', C4: 'Marshall|0', C5: 'Gambit Dame accepté|0', D1: 'Nimzo-Indienne|0', D2: 'Est-Indienne|0', D6: 'Est-Indienne|0', D3: 'Grünfeld|0', D4: 'Benoni et Benko|0', D5: 'Budapest|0',
  E1: 'Hollandaise|0', E4: 'Hollandaise|0', E2: 'Moderne et Pirc|0', E3: 'Englund et Owen|0', E5: 'Benoni ancienne|0' };
const SYS: Record<string, string> = {}; for (const [s, k] of Object.entries(OF)) SYS[k] ??= s; Object.assign(SYS, { 'Semi-Slave|1': 'A1', 'Sveshnikov|1': 'B2', 'Hollandaise|0': 'E4' });
const NAME: Record<string, string> = { 'Autres|1': 'Anglaise, Réti…', 'Autres|0': 'Débuts rares', 'Marshall|0': 'Défense Marshall', 'Bowdler|1': 'Bowdler' };
const nameOf = (k: string) => NAME[k] ?? k.slice(0, -2);
/** Les groupes, dans l'ordre où l'adversaire choisit. */
const GROUPS: Record<Color, [string, string[]][]> = {
  b: [['Contre 1.e4', ['Sveshnikov', 'Bowdler', 'Alapin', 'Grand Prix', 'Fermée', 'Rossolimo', 'Smith-Morra']], ['Contre 1.d4', ['Semi-Slave', 'Londres', "Slave d'échange", 'Vieille Benoni']], ['Contre le reste', ['Autres']]],
  w: [['1.d4 d5', ['Gambit Dame refusé', 'Slave', 'Gambit Dame accepté', 'Marshall', 'Albin']], ['1.d4 Nf6', ['Est-Indienne', 'Nimzo-Indienne', 'Benoni et Benko', 'Benoni ancienne', 'Budapest', 'Grünfeld']], ['Autres réponses', ['Englund et Owen', 'Moderne et Pirc', 'Hollandaise', 'Autres']]],
};
const keyOfGame = (g: Game) => OF[openingOfGame(g.id) ?? ''] ?? `Autres|${g.color === 'w' ? 0 : 1}`;
/** L'Elo d'avant les parties de l'appareil, un point par jour. */
export const eloBefore = (t: number) => B.elo.map(([d, e]) => ({ t: Date.parse(d + 'T12:00Z') / 1000, e })).filter(p => p.t < t - 43200);
export const lessonUrl = (key: string, back?: string) => `#/comprendre/${encodeURIComponent(key)}${back ? `?r=${encodeURIComponent(back)}` : ''}`;
/** La leçon d'une ouverture du cours : son adresse, et sa première idée. */
export function lessonOf(sys: string): { key: string; first: string; n: number } | null { const key = OF[sys], l = key && B.lecons[key]; return l ? { key, first: l[0], n: l[1] } : null; }
/** Le texte d'une leçon : les pièces en figurines, un coup jamais coupé en fin de ligne. */
const rich = (t: string) => esc(t).replace(/(\d+\.|\d*…)?(?:([NBRQK])([a-h]?[1-8]?x?[a-h][1-8][+#]?)|([a-h](?:x[a-h])?[1-8](?:-[a-h][1-8])?[+#]?))/g, (_, n = '', p, sq, pawn) => p ? `<span class="nb">${n}${fig(p)}${sq}</span>` : n ? `<span class="nb">${n}${pawn}</span>` : pawn);
const fig = (p: string) => `<img class="fi" alt="${p}" src="${pieceSrc(p.toLowerCase())}">`;
const move = (s: string) => s.replace(/^[NBRQK]/, p => fig(p));

let side: Color | null = null;
/** Mes ouvertures, sur toutes mes rapides : ce qu'elles me rapportent, et ce que je n'y comprends pas encore. Une ligne ouvre sa leçon. */
export function openingsTable(root: HTMLElement): void {
  const T = openingTally(store.games.filter(g => !store.state.ignored[g.id]), keyOfGame), me = side ??= 'b', c = me === 'w' ? 0 : 1, sg = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  const row = (k: string, r: number[]) => { const l = B.lecons[k], pt = (r[1] + r[2] / 2) / r[0], href = l ? lessonUrl(k) : SYS[k] ? `#/o/${SYS[k]}?v=parties` : '#/progres?v=parties';
    return `<a class="bil-r ${pt >= .55 ? 'up' : pt <= .45 ? 'dn' : ''}" href="${href}"><b>${esc(nameOf(k))}<small>${l ? rich(l[0]) : ''}</small></b><span>${r[0]}</span><span>${r[1]}</span><span>${r[2]}</span><span>${r[3]}</span><span class="e">${sg(r[4])}</span></a>`; };
  const groups = GROUPS[me].map(([t, L]) => { const R = L.map((n): [string, number[]] => [`${n}|${c}`, T.get(`${n}|${c}`) ?? []]).filter(x => x[1][0]).sort((a, b) => b[1][0] - a[1][0]);
    return R.length ? `<div class="bil-h"><h3>${t}</h3><abbr title="Parties">J</abbr><abbr title="Gagnées">G</abbr><abbr title="Nulles">N</abbr><abbr title="Perdues">P</abbr><span>Elo</span></div>${R.map(([k, r]) => row(k, r)).join('')}` : ''; }).join('');
  const f = 'Ton pion f|0', extra = me === 'w' && B.lecons[f] ? `<a class="bil-x" href="${lessonUrl(f)}"><span><b>Ton pion f</b><small>Dans toutes tes ouvertures : ${rich('f4')} te coûte cher</small></span>${icon('chev', 'chev')}</a>` : '';
  root.innerHTML = `<div class="bil-t"><h2>Tes ouvertures</h2></div><div class="seg" role="group" aria-label="Camp">${(['w', 'b'] as const).map(s => `<button type="button" data-side="${s}" aria-pressed="${s === me}">${s === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'}</button>`).join('')}</div>${extra}${groups}`;
  root.querySelector<HTMLElement>('.seg')!.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-side]'); if (b && b.dataset.side !== side) { side = b.dataset.side as Color; openingsTable(root); } };
}

/* ---------- la leçon ---------- */
/** Où j'en étais, et les questions déjà répondues : on reprend au même endroit. */
const at = new Map<string, number>(), done = new Set<string>();
const longDay = (d: string) => new Date(d + 'T12:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
const shortDay = (d: string) => new Date(d + 'T12:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const split = (s?: string) => (s ? s.split(' ') : []);
const PTS: Record<number, string> = { 100: 'gagnée', 50: 'nulle', 0: 'perdue' };

export function mountLesson(root: HTMLElement, key: string, back: string, header: (title: string, sub: string) => void): () => void {
  let off = false, stopAll = () => { /* pas encore monté */ };
  root.innerHTML = '<p class="status">Chargement…</p>';
  lessons().then(D => { if (off) return; const L = D[key]; if (!L) { root.innerHTML = `<section class="empty"><p>Pas encore de leçon pour cette ouverture.</p><a class="btn" href="${back}">Retour</a></section>`; return; } stopAll = start(root, key, L, back, header); },
    () => { if (!off) root.innerHTML = `<section class="empty"><p>La leçon n'a pas pu être chargée. Vérifie ta connexion.</p><a class="btn" href="${back}">Retour</a></section>`; });
  return () => { off = true; stopAll(); };
}
function start(root: HTMLElement, key: string, L: Lesson, back: string, header: (title: string, sub: string) => void): () => void {
  const S = screens(L), me: Color = key.endsWith('|0') ? 'w' : 'b';
  root.innerHTML = `<div class="trainer lec"><div class="tboard"><div id="board"></div><div class="mstrip" id="ms" role="group" aria-label="Les coups"></div></div>
    <div class="tside"><div class="lx" id="lx" aria-live="polite"></div><nav class="lnav"><button type="button" class="btn" id="lp" aria-label="Étape précédente">${icon('back')}</button><div class="lpg" id="lpg" role="img"></div><button type="button" class="btn pri" id="ln"></button></nav></div></div>`;
  const ms = $('#ms', root), lx = $('#lx', root), next = $<HTMLButtonElement>('#ln', root), prev = $<HTMLButtonElement>('#lp', root);
  let n = Math.min(at.get(key) ?? 0, S.length - 1), timer = 0, game = new Chess(), last: Move | null = null, ask: { ok: string[]; miss: number } | null = null, pick = -1, ply = 0;
  /** Les coups à l'écran, ce qu'on dessine au bout, et où l'on en est. */
  let line: string[] = [], cut = 0, marks: { a: NonNullable<Step['a']>; c: string[] } = { a: [], c: [] };
  const board = new Board($('#board', root), { movable: () => ask && !timer ? me : null, onMove: m => attempt(m), onDead: (_, sd) => { if (ask && sd) board.only(sd); } });
  const stop = () => { clearTimeout(timer); timer = 0; };
  const draw = () => board.overlay({ arrows: marks.a.map(([m, c]) => ({ from: m.slice(0, 2), to: m.slice(2, 4), cls: c })), marks: marks.c.map(sq => ({ sq, cls: 'ring' })) });
  /** Pose la position après `k` coups. `move` : le dernier coup glisse. */
  function show(k: number, slide = false, quiet = true) {
    game = new Chess(); last = null; for (const s of line.slice(0, k)) last = tryMove(game, s); ply = k;
    board.set(game, me, last, slide, quiet); if (k === line.length) draw();
    ms.querySelectorAll<HTMLElement>('.mc').forEach((b, i) => { b.classList.toggle('cur', i + 1 === k); if (i + 1 === k) ms.scrollTo({ left: b.offsetLeft - ms.clientWidth / 2 + b.offsetWidth / 2, behavior: slide && !calm() ? 'smooth' : 'auto' }); });
    if (!k) ms.scrollTo({ left: 0 });
  }
  /** Déroule les coups de `from` à `to`, un par un, puis `end`. */
  function roll(from: number, to: number, ms_: number, end?: () => void) {
    stop(); if (from >= to || calm()) { show(to); end?.(); return; }
    let k = from; const step = () => { k++; const over = k >= to; timer = over ? 0 : window.setTimeout(step, ms_); show(k, true); if (over) end?.(); };
    show(k); timer = window.setTimeout(step, ms_ + 180);
  }
  /** Les coups sous l'échiquier : ceux qui racontent la partie, puis ceux dont on parle. */
  function strip(full: string[], k: number) {
    ms.innerHTML = full.map((s, i) => `<button type="button" class="mc${i < k ? '' : ' key'}" data-k="${i + 1}">${i % 2 ? (i === k ? `<span class="n">${(i + 1) / 2}…</span>` : '') : `<span class="n">${i / 2 + 1}.</span>`}${move(s)}</button>`).join('');
      }
  /** Va à une position. Une partie nouvelle se raconte depuis le premier coup, ou depuis l'endroit où elle quitte celle qu'on regardait. */
  function goTo(h: string[], m: string[], o: { a?: Step['a']; c?: string[]; to: number; tell: boolean }) {
    const was = line.slice(0, ply), full = [...h, ...m]; let p = 0; while (p < was.length && p < h.length && was[p] === h[p]) p++;
    line = full; cut = h.length; marks = { a: o.a ?? [], c: o.c ?? [] }; strip(full, cut);
    if (o.tell && p < h.length) roll(p, o.to, Math.max(95, Math.min(230, 2600 / (h.length - p)))); else { stop(); show(o.to); }
  }
  const where = (s?: Step) => s?.g ? `Ta partie du ${longDay(s.g[0])}, ${PTS[s.g[1]]}` : 'La ligne de ton cours';
  const go = (k: number) => { if (k < 0) return; if (k >= S.length) { goPage(back, true); return; } const fwd = k > n; n = k; at.set(key, n); pick = -1; screen(fwd); };
  const label = (k?: 'ok' | 'ko') => k === 'ok' ? '<h3 class="lk ok">Le conseil</h3>' : k === 'ko' ? '<h3 class="lk ko">Ce qui coince</h3>' : '';

  function screen(fwd: boolean, found = false) {
    stop(); ask = null; const s = S[n], name = nameOf(key); let btn = 'Suivant', act = () => go(n + 1), quietBtn = false, sub = '', html = '';
    if (s.k === 'une') { const x = L.i[0].s[0]; html = `<h1>${rich(L.t)}</h1><div class="lids">${L.i.map((y, i) => `<button type="button" data-go="${S.findIndex(z => z.k === 'idee' && z.i === i)}"><i>${i + 1}</i><b>${rich(y.h)}</b><span>${y.n.replace(' sur ', '/')}</span></button>`).join('')}</div>`; btn = 'Commencer'; sub = where(x); goTo(split(x.h), [], { to: split(x.h).length, tell: fwd || !line.length }); }
    else if (s.k === 'idee') { const y = L.i[s.i], x = y.s[0]; html = `<h2><i>${s.i + 1}</i>${rich(y.h)}</h2><p>${rich(y.i)}</p>`; sub = where(x); goTo(split(x.h), [], { a: x.m ? [] : x.a, c: x.m ? [] : x.c, to: split(x.h).length, tell: fwd }); }
    else if (s.k === 'pas') { const x = L.i[s.i].s[s.j], h = split(x.h), m = split(x.m), id = `${key}:${s.i}:${s.j}`; sub = where(x);
      if (x.q && !done.has(id)) { ask = { ok: x.q, miss: 0 }; const l = h[h.length - 1], num = `${Math.ceil(h.length / 2)}${h.length % 2 ? '.' : '…'}`;
        html = `<h2>À toi. Que joues-tu ?</h2>${l ? `<p class="lo">Il vient de jouer <span class="nb">${num}${move(l)}</span>.</p>` : ''}<p class="lo" id="say"></p>`; btn = 'Montre-moi'; quietBtn = true; act = () => { done.add(id); screen(true); }; goTo(h, [], { to: h.length, tell: fwd }); }
      else { const seen = found || !m.length || !fwd; html = `<div class="lt ${x.k ?? ''}">${found ? '<h3 class="lk ok">Bien vu</h3>' : label(x.k)}<p>${rich(x.t)}</p></div>`;
        goTo(h, m, { a: x.a, c: x.c, to: seen ? (found ? h.length + 1 : h.length + m.length) : h.length, tell: fwd && !found });
        const more = found ? m.length > 1 : !seen; if (more) { btn = 'Voir la suite'; act = () => { const f = Math.max(ply, cut); next.textContent = 'Suivant'; next.onclick = () => go(n + 1); roll(ply < cut ? cut : f, line.length, 750); }; } } }
    else if (s.k === 'regle') { const y = L.i[s.i]; if (pick < 0) pick = 0; const g = y.p[pick], more = s.i < L.i.length - 1;
      html = `<div class="lr"><h3>À retenir</h3><p>${rich(y.r)}</p></div>${y.p.length ? `<div class="lgs" role="group" aria-label="Tes parties">${y.p.map((z, i) => `<button type="button" data-g="${i}" aria-pressed="${i === pick}"><i class="${z[1] === 100 ? 'W' : z[1] ? 'D' : 'L'}"></i>${shortDay(z[0])}</button>`).join('')}</div>${g && store.games.some(q => q.id === g[3]) ? `<a class="quiet lgo" href="${gameUrl(g[3], split(g[2]).length, lessonUrl(key, back))}">Voir cette partie</a>` : ''}` : ''}`;
      btn = more ? 'Idée suivante' : 'Suivant'; if (g) { sub = `Ta partie du ${longDay(g[0])}, ${PTS[g[1]]}`; const h = split(g[2]), u = new Chess(); let mv: Move | null = null; for (const q of h) mv = tryMove(u, q); goTo(h.slice(0, -1), h.slice(-1), { a: mv ? [[mv.from + mv.to, 'ko']] : [], to: h.length, tell: false }); } }
    else { html = `<h1>À retenir</h1><div class="lr all">${L.i.map((y, i) => `<button type="button" data-go="${S.findIndex(z => z.k === 'idee' && z.i === i)}"><b>${rich(y.h)}</b>${rich(y.r)}</button>`).join('')}</div>${L.b[0] ? `<h3 class="lh">Ce que tu fais bien</h3><p>${rich(L.b[0])}</p>` : ''}${SYS[key] ? `<a class="quiet lgo" href="#/o/${SYS[key]}">Ouvrir le cours</a>` : ''}`; btn = 'Terminer'; act = () => { at.delete(key); goPage(back, true); }; sub = ''; }
    // à la fin, plus rien à regarder sur l'échiquier : la place est aux règles
    root.firstElementChild!.classList.toggle('end', s.k === 'fin'); ms.hidden = s.k === 'une';
    header(name, sub); lx.className = `lx k-${s.k}`; lx.innerHTML = html; lx.scrollTop = 0; if (lx.scrollHeight > lx.clientHeight + 2) lx.classList.add('sm'); if (s.k === 'regle' && lx.scrollHeight > lx.clientHeight + 2) ms.hidden = true; swapIn(lx);
    prev.disabled = !n; next.textContent = btn; next.classList.toggle('pri', !quietBtn); next.onclick = act; $('#board', root).classList.toggle('mine', !!ask);
    // l'avancée : un trait par idée
    const parts = [-1, ...L.i.map((_, i) => i), 99], of = (z: Screen) => 'i' in z ? z.i : z.k === 'une' ? -1 : 99; const pg = $('#lpg', root); pg.setAttribute('aria-label', `Étape ${n + 1} sur ${S.length}`);
    pg.innerHTML = parts.map(v => { const I = S.flatMap((z, i) => of(z) === v ? [i] : []); return `<i style="flex:${v < 0 || v > 9 ? 1 : 3}"><u style="width:${100 * Math.max(0, Math.min(1, (n - I[0] + 1) / I.length))}%"></u></i>`; }).join('');
  }
  function attempt(m: Move) {
    const s = S[n]; if (!ask || s.k !== 'pas') return; const id = `${key}:${s.i}:${s.j}`, x = L.i[s.i].s[s.j];
    if (ask.ok.includes(uciOf(m))) { done.add(id); const same = split(x.m)[0]?.replace(/[+#]$/, '') === m.san.replace(/[+#]$/, ''); if (same) { screen(true, true); board.cheer(m.to); } else screen(true); return; }
    board.set(game, me, last); board.refuse(m); if (++ask.miss >= 2) { done.add(id); setTimeout(() => { if (S[n] === s) screen(true); }, 420); return; }
    const say = lx.querySelector('#say'); if (say) say.innerHTML = `<span class="nb">${move(m.san)}</span> n'est pas l'idée. Essaie encore.`;
  }
  prev.onclick = () => go(n - 1);
  ms.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (!b || ask && +b.dataset.k! > cut) return; stop(); show(+b.dataset.k!, true, false); };
  lx.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-g]'); if (!b) return; if (b.dataset.go) go(+b.dataset.go); else { pick = +b.dataset.g!; const l = lx.querySelector('.lgs')?.scrollLeft ?? 0; screen(false); const g = lx.querySelector('.lgs'); if (g) g.scrollLeft = l; } };
  const keys = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') next.click(); else if (e.key === 'ArrowLeft') prev.click(); };
  window.addEventListener('keydown', keys); screen(true);
  return () => { stop(); window.removeEventListener('keydown', keys); board.destroy(); };
}
