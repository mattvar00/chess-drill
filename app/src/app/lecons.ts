/**
 * Comprendre une ouverture : ce que je n'y comprends pas, expliqué sur mes parties, puis joué. Un seul échiquier ; la partie se raconte
 * d'abord depuis le premier coup, puis vient l'explication, puis la règle à retenir. Les leçons sont écrites une fois (scripts/lecons).
 */
import { Chess, tryMove, uciOf, type Move } from '../core/chess';
import type { Color, Game } from '../core/types';
import suivi from '../data/suivi.json';
import { BILAN, OF, UNTIL, keyOfSys, nameOf, openingTally, screens, type Lesson, type Screen, type Step } from '../core/lecons';
import { myWpOf, state, verdict, type Rule, type Verdict } from '../core/suivi';
import { Board } from '../ui/board';
import { move, rich } from '../ui/notation';
import { $, esc, icon } from '../ui/dom';
import { calm, swapIn } from '../ui/motion';
import { explorerSlot } from './explorer';
import { gameUrl } from './games';
import { go as goPage } from './nav';
import { openingOfGame } from './openings';
import { store } from './store';
import { missedLine } from './trunk';
import { gesture } from '../core/neuf';

const B = BILAN, titles = Object.fromEntries(Object.entries(BILAN.lecons).map(([k, l]) => [k, l[0]])) as Record<string, string[]>;
let all: Promise<Record<string, Lesson>> | null = null;
const lessons = () => all ??= import('../data/lecons.json').then(m => m.default as unknown as Record<string, Lesson>);

/* ---------- mes ouvertures : le bilan, et la leçon de chacune ---------- */
const SYS: Record<string, string> = {}; for (const [s, k] of Object.entries(OF)) SYS[k] ??= s; Object.assign(SYS, { 'Semi-Slave|1': 'A1', 'Sveshnikov|1': 'B2', 'Hollandaise|0': 'E4' });
/** Les groupes, dans l'ordre où l'adversaire choisit. */
const GROUPS: Record<Color, [string, string[]][]> = {
  b: [['Contre 1.e4', ['Sveshnikov', 'Bowdler', 'Alapin', 'Grand Prix', 'Fermée', 'Rossolimo', 'Smith-Morra']], ['Contre 1.d4', ['Semi-Slave', 'Londres', "Slave d'échange", 'Vieille Benoni']], ['Contre le reste', ['Autres']]],
  w: [['1.d4 d5', ['Gambit Dame refusé', 'Slave', 'Gambit Dame accepté', 'Marshall', 'Albin']], ['1.d4 Nf6', ['Est-Indienne', 'Nimzo-Indienne', 'Benoni et Benko', 'Benoni ancienne', 'Budapest', 'Grünfeld']], ['Autres réponses', ['Englund et Owen', 'Moderne et Pirc', 'Hollandaise', 'Autres']]],
};
const keyOfGame = (g: Game) => keyOfSys(openingOfGame(g.id), g.color);
/** L'Elo d'avant les parties de l'appareil, un point par jour. */
export const eloBefore = (t: number) => B.elo.map(([d, e]) => ({ t: Date.parse(d + 'T12:00Z') / 1000, e })).filter(p => p.t < t - 43200);
export const lessonUrl = (key: string, back?: string, idea?: number) => { const q = new URLSearchParams({ ...(back ? { r: back } : {}), ...(idea != null ? { i: String(idea) } : {}) }).toString(); return `#/comprendre/${encodeURIComponent(key)}${q ? '?' + q : ''}`; };

/* ---------- le suivi : est-ce que je refais l'erreur ? ---------- */
const W = suivi as unknown as Record<string, { r: Rule[]; p: string }[]>;
export interface Seen { key: string; i: number; v: Verdict; ply: number }
const memo = new Map<string, Seen[]>();
/** Ce qu'une rapide dit des idées de son ouverture (et de mon pion f). Calculé une fois par partie. */
export function seenIn(g: Game): Seen[] {
  if (g.tc !== 'rapid') return []; const id = `${g.id}:${g.wp?.length ?? 0}`, had = memo.get(id); if (had) return had;
  const out = [keyOfGame(g), ...(g.color === 'w' ? ['Ton pion f|0'] : [])].flatMap(key => (W[key] ?? []).flatMap((x, i) => { const v = verdict(x.r, g.sans, g.color === 'w', myWpOf(g)); return v ? [{ key, i, ...v }] : []; }));
  memo.set(id, out); return out;
}
/** Où en est chaque idée d'une ouverture : mes cinq dernières fois, et si elle est acquise depuis la leçon. */
export function progress(key: string) {
  const G = store.games.filter(g => g.t > UNTIL && g.wp?.length && !store.state.ignored[g.id]).sort((a, b) => a.t - b.t);
  return (W[key] ?? []).map((x, i) => state(x.p, G.flatMap(g => seenIn(g).filter(s => s.key === key && s.i === i).map(s => s.v))));
}
const marks5 = (last: Verdict[]) => `<span class="fm" role="img" aria-label="Tes ${last.length} dernières fois : ${last.map(v => v === 'ok' ? 'réussi' : 'raté').join(', ')}">${last.map(v => `<i class="${v}"></i>`).join('')}</span>`;
/** Ce que la partie change pour cette erreur. */
const won = (s: Seen) => { const p = progress(s.key)[s.i], left = p.need - p.streak; return s.v === 'ko' ? 'Refaite : elle reprend ses vies.' : p.done ? 'Battue !' : `Réussie : ${p.streak ? `encore ${left} fois.` : 'bien joué.'}`; };
/** Après une journée : ce que mes parties disent des leçons, l'erreur refaite d'abord. Vide si rien ne s'est présenté. */
export function lessonNews(day: Game[]): string {
  const S = day.filter(g => g.wp?.length && g.t > UNTIL).flatMap(g => seenIn(g).map(s => ({ ...s, g }))).sort((a, b) => (a.v === b.v ? b.g.t - a.g.t : a.v === 'ko' ? -1 : 1)).filter((s, i, L) => L.findIndex(x => x.key === s.key && x.i === s.i) === i).slice(0, 2);
  return S.length ? `<section class="grp"><h2 class="op-h">Tes erreurs à battre, dans ces parties</h2><div class="surf card list">${S.map(s => `<a class="rowi lnw" href="${lessonUrl(s.key, '#/', s.i)}"><span class="lnv ${s.v}">${icon(s.v === 'ok' ? 'check' : 'close')}</span><span class="body"><b>${rich(titles[s.key]?.[s.i] ?? '')}</b><small>${won(s)} ${esc(nameOf(s.key))} contre ${esc(s.g.opp)}</small></span>${lives(progress(s.key)[s.i])}</a>`).join('')}</div></section>` : '';
}
/** La leçon d'une ouverture du cours : son adresse, et sa première idée. */
export function lessonOf(sys: string): { key: string; first: string; n: number } | null { const key = OF[sys], l = key && B.lecons[key]; return l ? { key, first: l[0][0], n: l[0].length } : null; }
/** Une règle : une phrase par ligne ; la situation, puis en gras ce qu'il faut faire. */
const rule = (t: string) => t.split(/(?<=[.?!])\s+(?=[A-ZÉÀ…]|[a-h][1-8]\s)/).map(s => { const m = /^((?:S’il|Si|Et si|Quand|Avant|Dès|Contre) [^:,]+)(,)\s(.+)$/.exec(s) ?? /^(.+?)(\s:)\s(.+)$/.exec(s); return `<span class="ru">${m ? `${rich(m[1])}${m[2]} <b>${rich(m[3])}</b>` : rich(s)}</span>`; }).join('');
const SIGN: Record<string, [string, string]> = { '?!': ['inacc', 'Imprécision'], '?': ['mistake', 'Erreur'], '??': ['blunder', 'Gaffe'] };

/* ---------- une erreur qui revient, trouvée la nuit ---------- */
const NEW = 'cd_neuf', lastOf = (L: Lesson) => L.i[0].p.map(p => p[0]).sort().pop() ?? '';
const seenAt = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(NEW) || '{}'); } catch { return {}; } };
/** Lue jusqu'au bout, elle ne revient que si je refais l'erreur. */
const seenNew = (key: string) => { const L = store.state.neuf?.[key]; if (!L) return; try { localStorage.setItem(NEW, JSON.stringify({ ...seenAt(), [key]: lastOf(L) })); } catch { /* stockage indisponible */ } };
/** Une erreur trouvée la nuit, dans les parties d'après : la même position, ou le même geste, avec ou sans dégât. */
function sinceNew(key: string, L: Lesson) {
  const at = (h: string) => { const c = new Chess(); for (const m of h.split(' ').slice(0, -1)) tryMove(c, m); return c.fen().split(' ').slice(0, 4).join(' '); };
  const spots = new Set(L.i[0].p.map(p => at(p[2]))), move = gesture(key.split(': ')[1].slice(0, -2)), of = key.split(': ')[0] + key.slice(-2), from = L.since ?? Date.parse(lastOf(L) + 'T23:59Z') / 1000, [k, n] = L.i[0].n.split(' sur ').map(Number), V: Verdict[] = [];
  for (const g of store.games.filter(g => g.tc === 'rapid' && g.t > from && g.wp?.length && !store.state.ignored[g.id] && keyOfGame(g) === of).sort((a, b) => a.t - b.t)) { const c = new Chess(), my = myWpOf(g)!, me = g.color === 'w' ? 0 : 1;
    for (let i = 0; i < Math.min(30, g.sans.length, my.length - 1); i++) { if (i % 2 === me && i >= 4 && (gesture(g.sans[i]) === move || spots.has(c.fen().split(' ').slice(0, 4).join(' ')))) { V.push(my[i] - my[i + 1] >= 5 ? 'ko' : 'ok'); break; } if (!tryMove(c, g.sans[i])) break; } }
  return state('k'.repeat(k || 1) + 'o'.repeat(Math.max(0, (n || 1) - (k || 1))), V);
}
/** Les vies d'une erreur : une de moins à chaque partie où je la réussis, toutes de retour si je la refais. */
const lives = (p: { streak: number; need: number }) => `<span class="lv" role="img" aria-label="Encore ${p.need - p.streak} réussites de suite">${Array.from({ length: p.need }, (_, i) => `<i class="${i < p.need - p.streak ? 'on' : ''}"></i>`).join('')}</span>`;
/**
 * Progrès : mes erreurs à battre, quatre au plus. Celle que la nuit vient de trouver, le plan oublié, puis celles de mes leçons que je refais
 * le plus, dans les ouvertures que je joue le plus ; enfin la position du cours que je rate, s'il reste de la place.
 */
function todo(): string {
  const S = seenAt(), N = Object.entries(store.state.neuf ?? {}).filter(([, l]) => l.i?.length), rows: string[] = [], beaten: string[] = [], cut = Math.max(0, ...store.games.map(g => g.t)) - 60 * 86400, count = new Map<string, number>();
  for (const g of store.games) if (g.tc === 'rapid' && g.t > cut) { const k = keyOfGame(g); count.set(k, (count.get(k) ?? 0) + 1); }
  const row = (href: string, what: string, sub: string, end = '') => rows.push(`<a class="rowi" href="${href}"><span class="body"><b>${what}</b><small>${sub}</small></span>${end || icon('chev', 'chev')}</a>`);
  const mine = N.filter(([k]) => !k.startsWith('Plan')).map(([k, l]) => ({ k, l, p: sinceNew(k, l) })), plan = N.find(([k, l]) => k.startsWith('Plan') && !(S[k] >= lastOf(l)));
  for (const { k, l, p } of mine) { if (p.done) beaten.push(l.i[0].h); else if (rows.length < 2) row(lessonUrl(k), rich(l.i[0].h), `${esc(nameOf(k))}, dans ${l.i[0].n.replace(' sur ', ' de tes ')} parties`, lives(p)); }
  if (plan) row(lessonUrl(plan[0]), 'Le plan oublié', `Contre ${esc(plan[1].i[0].s[0].g?.[2] ?? '')}, un bon coup ${plan[1].i[0].n}`);
  const L = Object.keys(W).flatMap(k => progress(k).map((p, i) => ({ k, i, p, w: p.last.filter(v => v === 'ko').length * Math.sqrt(k.startsWith('Ton pion') ? 6 : count.get(k) ?? 0) })));
  for (const x of L) if (x.p.done) beaten.push(titles[x.k]?.[x.i] ?? '');
  for (const { k, i, p } of L.filter(x => !x.p.done && x.w && titles[x.k]?.[x.i]).sort((a, b) => b.w - a.w)) { if (rows.length >= 4) break; row(lessonUrl(k, undefined, i), rich(titles[k][i]), `${esc(nameOf(k))}, ratée ${p.last.filter(v => v === 'ko').length} fois sur ${p.last.length}`, lives(p)); }
  const m = rows.length < 4 ? missedLine() : null; if (m) row(`${m.href}&r=${encodeURIComponent('#/progres')}`, `Oublié : ${rich(m.move)}`, `${esc(m.where)}, ratée ${m.n} fois en partie`);
  return rows.length ? `<div class="bil-t"><h2>Tes erreurs à battre</h2><p>Réussis-en une dans une vraie partie : elle perd une vie. Refais-la : elle les reprend toutes.</p></div><div class="surf card list todo">${rows.join('')}</div>${beaten.length ? `<p class="won">${icon('check')}<span><b>${beaten.length} battue${beaten.length > 1 ? 's' : ''}</b> ${beaten.slice(-3).map(rich).join(', ')}</span></p>` : ''}` : '';
}

let side: Color | null = null;
/** Mes ouvertures, sur toutes mes rapides : ce qu'elles me rapportent, et ce que je n'y comprends pas encore. Une ligne ouvre sa leçon. */
export function openingsTable(root: HTMLElement): void {
  const T = openingTally(store.games.filter(g => !store.state.ignored[g.id]), keyOfGame), me = side ??= 'b', c = me === 'w' ? 0 : 1, sg = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v);
  const row = (k: string, r: number[]) => { const l = B.lecons[k], pt = (r[1] + r[2] / 2) / r[0], href = l ? lessonUrl(k) : SYS[k] ? `#/o/${SYS[k]}?v=parties` : '#/progres?v=parties';
    const seg = (n: number, c: string) => (n ? `<i class="${c}" style="flex:${n}">${n / r[0] >= .13 ? n : ''}</i>` : '');
    return `<a class="bil-r ${pt >= .55 ? 'up' : pt <= .45 ? 'dn' : ''}" href="${href}"><b>${esc(nameOf(k))}${l ? next(k, l[0]) : ''}</b><span class="wlb" role="img" aria-label="${r[0]} parties : ${r[1]} gagnées, ${r[2]} nulles, ${r[3]} perdues">${seg(r[1], 'w')}${seg(r[2], 'd')}${seg(r[3], 'l')}</span><span class="e">${sg(r[4])}</span></a>`; };
  // sous chaque nom, la première idée pas encore acquise ; en vert quand elle vient d'être réussie
  const next = (k: string, T2: string[]) => { const P = progress(k), i = P.findIndex(p => !p.done); return i < 0 ? '<small class="ok">Leçon acquise</small>' : `<small${P[i].streak ? ' class="ok"' : ''}>${rich(T2[i])}${P[i].streak ? `<br>Réussi ${P[i].streak > 1 ? `${P[i].streak} fois de suite` : 'la dernière fois'}` : ''}</small>`; };
  const groups = GROUPS[me].map(([t, L]) => { const R = L.map((n): [string, number[]] => [`${n}|${c}`, T.get(`${n}|${c}`) ?? []]).filter(x => x[1][0]).sort((a, b) => b[1][0] - a[1][0]);
    return R.length ? `<div class="bil-h"><h3>${t}</h3><span class="wdh"><i>gagnées</i><i>perdues</i></span><span>Elo</span></div>${R.map(([k, r]) => row(k, r)).join('')}` : ''; }).join('');
  const f = 'Ton pion f|0', extra = me === 'w' && B.lecons[f] ? `<a class="bil-x" href="${lessonUrl(f)}"><span><b>Ton pion f</b><small>Dans toutes tes ouvertures : ${rich('f4')} te coûte cher</small></span>${icon('chev', 'chev')}</a>` : '';
  root.innerHTML = `${todo()}<div class="bil-t"><h2>Tes ouvertures</h2></div><div class="seg" role="group" aria-label="Camp">${(['w', 'b'] as const).map(s => `<button type="button" data-side="${s}" aria-pressed="${s === me}">${s === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'}</button>`).join('')}</div>${extra}${groups}`;
  root.querySelector<HTMLElement>('.seg')!.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-side]'); if (b && b.dataset.side !== side) { side = b.dataset.side as Color; openingsTable(root); } };
}

/* ---------- la leçon ---------- */
/** Où j'en étais, et les questions déjà répondues : on reprend au même endroit. */
const at = new Map<string, number>(), done = new Set<string>(), told = new Set<string>();
const longDay = (d: string) => new Date(d + 'T12:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
const shortDay = (d: string) => new Date(d + 'T12:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const split = (s?: string) => (s ? s.split(' ') : []);
const PTS: Record<number, string> = { 100: 'gagnée', 50: 'nulle', 0: 'perdue' };

export function mountLesson(root: HTMLElement, key: string, back: string, header: (title: string, sub: string) => void, idea?: number): () => void {
  let off = false, stopAll = () => { /* pas encore monté */ };
  root.innerHTML = '<p class="status">Chargement…</p>';
  lessons().then(D => { if (off) return; const L = D[key] ?? store.state.neuf?.[key]; if (!L) { root.innerHTML = `<section class="empty"><p>Pas encore de leçon pour cette ouverture.</p><a class="btn" href="${back}">Retour</a></section>`; return; } if (idea != null) at.set(key, Math.max(0, screens(L).findIndex(s => s.k === 'idee' && s.i === idea))); stopAll = start(root, key, L, back, header); },
    () => { if (!off) root.innerHTML = `<section class="empty"><p>La leçon n'a pas pu être chargée. Vérifie ta connexion.</p><a class="btn" href="${back}">Retour</a></section>`; });
  return () => { off = true; stopAll(); };
}
function start(root: HTMLElement, key: string, L: Lesson, back: string, header: (title: string, sub: string) => void): () => void {
  const S = screens(L), me: Color = key.endsWith('|0') ? 'w' : 'b';
  root.innerHTML = `<div class="trainer lec"><div class="tboard"><div id="board"></div><div class="mstrip" id="ms" role="group" aria-label="Les coups"></div></div>
    <div class="tside"><div class="lmain" id="lm"><div class="lx" id="lx" aria-live="polite"></div><nav class="lnav"><button type="button" class="btn" id="lp" aria-label="Étape précédente">${icon('back')}</button><div class="lpg" id="lpg" role="img"></div><button type="button" class="btn pri" id="ln"></button></nav></div><div id="xp" hidden></div></div></div>`;
  const ms = $('#ms', root), lx = $('#lx', root), next = $<HTMLButtonElement>('#ln', root), prev = $<HTMLButtonElement>('#lp', root);
  let n = Math.min(at.get(key) ?? 0, S.length - 1), timer = 0, game = new Chess(), last: Move | null = null, ask: { ok: string[]; miss: number } | null = null, pick = -1, ply = 0;
  /** Finir le film en cours, s'il y en a un. */
  let film: (() => void) | null = null;
  /** Les coups à l'écran, ce qu'on dessine au bout, et où l'on en est. */
  let line: string[] = [], cut = 0, signs: NonNullable<Step['e']> = {}, marks: { a: NonNullable<Step['a']>; c: string[] } = { a: [], c: [] };
  const board = new Board($('#board', root), { movable: () => XS.active() ? XS.active()!.movable() : ask && !timer ? me : null, onMove: m => (XS.active() ? XS.active()!.onMove(m) : attempt(m)), onDead: (_, sd) => { if (!XS.active() && ask && sd) board.only(sd); } });
  /** L'explorateur part de la position à l'écran, avec toute la suite de la leçon. Fermé tant que je cherche : il donnerait la réponse. */
  const XS = explorerSlot(board, () => $('#lm', root), () => $('#xp', root), () => { film?.(); stop(); ms.hidden = true; return { fen: new Chess().fen(), orient: me, lines: line.length ? [{ label: 'La leçon', sans: line }] : [], start: line.length ? ply : undefined }; }, () => { ms.hidden = S[n].k === 'une'; show(ply); });
  const stop = () => { clearTimeout(timer); timer = 0; };
  /** Le signe d'un coup raconté (?!, ?, ??), sur sa case. Tant que je cherche, la question ne dit pas que le dernier coup était mauvais. */
  const signOf = (k: number) => k === cut && hush ? undefined : signs[k];
  const badge = (k: number) => { const t = signOf(k)?.[0]; return t && last ? { sq: last.to, text: t, cls: SIGN[t][0], label: SIGN[t][1] } : null; };
  let hush = false;
  const draw = () => board.overlay({ badge: badge(ply), arrows: marks.a.map(([m, c]) => ({ from: m.slice(0, 2), to: m.slice(2, 4), cls: c })), marks: marks.c.map(sq => ({ sq, cls: 'ring' })) });
  /** Pose la position après `k` coups. `move` : le dernier coup glisse. */
  function show(k: number, slide = false, quiet = true) {
    game = new Chess(); last = null; for (const s of line.slice(0, k)) last = tryMove(game, s); ply = k;
    board.set(game, me, last, slide, quiet); if (k === line.length) draw(); else if (signOf(k)) board.overlay({ badge: badge(k) });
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
    ms.innerHTML = full.map((s, i) => `<button type="button" class="mc${i < k ? '' : ' key'}" data-k="${i + 1}">${i % 2 ? (i === k ? `<span class="n">${(i + 1) / 2}…</span>` : '') : `<span class="n">${i / 2 + 1}.</span>`}${move(s)}${signOf(i + 1) ? `<i class="sg-${SIGN[signs[i + 1][0]][0]}">${signs[i + 1][0]}</i>` : ''}</button>`).join('');
  }
  /** Va à une position, sans film. */
  function goTo(h: string[], m: string[], o: { a?: Step['a']; c?: string[]; to: number; e?: Step['e']; secret?: boolean }) {
    stop(); signs = o.e ?? {}; hush = !!o.secret; line = [...h, ...m]; cut = h.length; marks = { a: o.a ?? [], c: o.c ?? [] }; strip(line, cut); show(o.to);
  }
  /**
   * Le film : la partie se raconte jusqu'à la position. Un coup, un temps ; à chaque phrase, il s'arrête le temps de la lire.
   * Il part du premier coup, ou de l'endroit où la partie quitte celle qu'on regardait. Vu une fois, il ne revient pas.
   */
  function tell(id: string, x: Step, whole: boolean, secret: boolean, then: () => void) {
    const h = split(x.h), was = line.slice(0, ply); let p = 0; while (!whole && p < was.length && p < h.length && was[p] === h[p]) p++;
    if (told.has(id) || h.length - p < 2 || calm()) { told.add(id); then(); return; }
    told.add(id); stop(); line = h; cut = h.length; signs = x.e ?? {}; hush = secret; marks = { a: [], c: [] }; strip(h, 0); ms.hidden = false; lx.className = 'lx film'; lx.innerHTML = '<p></p>'; $('#board', root).classList.remove('mine'); root.firstElementChild!.classList.remove('end');
    XS.available(false, 'L\'explorateur s\'ouvre à la fin du film.'); const end = () => { stop(); film = null; then(); }; film = end; next.textContent = 'Passer'; next.classList.remove('pri'); next.onclick = end; prev.disabled = !n;
    let k = p; const step = () => { if (k >= h.length) { end(); return; } k++; show(k, true, false); const z = signOf(k), mine = (k % 2 === 1) === (me === 'w'), c = x.r?.[k] ?? '', el = lx.querySelector('p')!;
      if (c || z) { el.innerHTML = `${z ? `<small class="sg-${SIGN[z[0]][0]}">${SIGN[z[0]][1]}, ${mine ? 'tu perds' : 'il perd'} ${z[1]} % de chances</small>` : ''}${rich(c)}`; swapIn(el); }
      timer = window.setTimeout(step, c || z ? Math.max(1900, Math.min(4200, 900 + 48 * c.length + (z ? 900 : 0))) : !p && k < 4 ? 480 : 640); };
    show(k); timer = window.setTimeout(step, 700);
  }
  const where = (s?: Step) => s?.g ? `Ta partie du ${longDay(s.g[0])}, ${PTS[s.g[1]]}` : 'La ligne de ton cours';
  const go = (k: number) => { if (k < 0) return; if (k >= S.length) { goPage(back, true); return; } const fwd = k > n; n = k; at.set(key, n); pick = -1; open(fwd); };
  /** Un écran s'ouvre : son film d'abord, s'il en a un. */
  const open = (fwd: boolean) => { film = null; const s = S[n], id = `${key}:${n}`, x = s.k === 'idee' ? L.i[s.i].s[0] : s.k === 'pas' ? L.i[s.i].s[s.j] : null;
    if (x && fwd) { header(nameOf(key), where(x)); bar(); tell(id, x, s.k === 'idee', !!x.q && !(s.k === 'pas' && done.has(`${key}:${s.i}:${s.j}`)), () => screen(true)); } else screen(fwd); };
  const label = (k?: 'ok' | 'ko') => k === 'ok' ? '<h3 class="lk ok">Le conseil</h3>' : k === 'ko' ? '<h3 class="lk ko">Ce qui coince</h3>' : '';

  function screen(fwd: boolean, found = false) {
    stop(); film = null; ask = null; const s = S[n], name = nameOf(key); let btn = 'Suivant', act = () => go(n + 1), quietBtn = false, sub = '', html = '';
    if (s.k === 'une') { const x = L.i[0].s[0]; const Q = progress(key); html = `<h1>${rich(L.t)}</h1>${Q.length ? '<p class="lfh">Tes 5 dernières fois</p>' : ''}<div class="lids">${L.i.map((y, i) => `<button type="button" data-go="${S.findIndex(z => z.k === 'idee' && z.i === i)}"><i>${i + 1}</i><b>${rich(y.h)}</b>${Q[i] ? marks5(Q[i].last) : ''}</button>`).join('')}</div>`; btn = 'Commencer'; sub = where(x); goTo(split(x.h), [], { to: split(x.h).length, e: x.e, secret: !!x.q }); }
    else if (s.k === 'idee') { const y = L.i[s.i], x = y.s[0]; html = `<h2><i>${s.i + 1}</i>${rich(y.h)}</h2><p>${rich(y.i)}</p>`; sub = where(x); goTo(split(x.h), [], { a: x.m ? [] : x.a, c: x.m ? [] : x.c, to: split(x.h).length, e: x.e, secret: !!x.q }); }
    else if (s.k === 'pas') { const x = L.i[s.i].s[s.j], h = split(x.h), m = split(x.m), id = `${key}:${s.i}:${s.j}`; sub = where(x);
      if (x.q && !done.has(id)) { ask = { ok: x.q, miss: 0 }; const l = h[h.length - 1], num = `${Math.ceil(h.length / 2)}${h.length % 2 ? '.' : '…'}`;
        html = `<h2>À toi. Que joues-tu ?</h2>${l ? `<p class="lo">Il vient de jouer <span class="nb">${num}${move(l)}</span>.</p>` : ''}<p class="lo" id="say"></p>`; btn = 'Montre-moi'; quietBtn = true; act = () => { done.add(id); screen(true); }; goTo(h, [], { to: h.length, e: x.e, secret: true }); }
      else { const seen = found || !m.length || !fwd; html = `<div class="lt ${x.k ?? ''}">${found ? '<h3 class="lk ok">Bien vu</h3>' : label(x.k)}<p>${rich(x.t)}</p></div>`;
        goTo(h, m, { a: x.a, c: x.c, to: seen ? (found ? h.length + 1 : h.length + m.length) : h.length, e: x.e });
        const more = found ? m.length > 1 : !seen; if (more) { btn = 'Voir la suite'; act = () => { const f = Math.max(ply, cut); next.textContent = 'Suivant'; next.onclick = () => go(n + 1); roll(ply < cut ? cut : f, line.length, 1000); }; } } }
    else if (s.k === 'regle') { const y = L.i[s.i]; if (pick < 0) pick = 0; const g = y.p[pick], more = s.i < L.i.length - 1;
      html = `<div class="lr"><h3>À retenir</h3><p>${rule(y.r)}</p>${y.w ? `<p class="rw"><b>Pourquoi ?</b> ${rich(y.w)}</p>` : ''}</div>${y.p.length ? `<div class="lgs" role="group" aria-label="Tes parties">${y.p.map((z, i) => `<button type="button" data-g="${i}" aria-pressed="${i === pick}"><i class="${z[1] === 100 ? 'W' : z[1] ? 'D' : 'L'}"></i>${shortDay(z[0])}</button>`).join('')}</div>${g && store.games.some(q => q.id === g[3]) ? `<a class="quiet lgo" href="${gameUrl(g[3], split(g[2]).length, lessonUrl(key, back))}">Voir cette partie</a>` : ''}` : ''}`;
      btn = more ? 'Idée suivante' : 'Suivant'; if (g) { sub = `Ta partie du ${longDay(g[0])}, ${PTS[g[1]]}`; const h = split(g[2]), u = new Chess(); let mv: Move | null = null; for (const q of h) mv = tryMove(u, q); goTo(h.slice(0, -1), h.slice(-1), { a: mv ? [[mv.from + mv.to, 'ko']] : [], to: h.length, e: g[4] }); } }
    else { html = `<h1>À retenir</h1><div class="lr all">${L.i.map((y, i) => `<button type="button" data-go="${S.findIndex(z => z.k === 'idee' && z.i === i)}"><span class="rt"><i>${i + 1}</i>${rich(y.h)}</span><p>${rule(y.r)}</p></button>`).join('')}</div>${L.b[0] ? `<div class="lb"><h3 class="lk ok">Ce que tu fais bien</h3><p>${rich(L.b[0])}</p></div>` : ''}${SYS[key] ? `<a class="lgo" href="#/o/${SYS[key]}">Ouvrir le cours${icon('chev', 'chev')}</a>` : ''}`; btn = 'Terminer'; act = () => { at.delete(key); seenNew(key); goPage(back, true); }; sub = ''; }
    // à la fin, plus rien à regarder sur l'échiquier : la place est aux règles
    root.firstElementChild!.classList.toggle('end', s.k === 'fin'); ms.hidden = s.k === 'une';
    header(name, sub); lx.className = `lx k-${s.k}`; lx.innerHTML = html; lx.scrollTop = 0; if (lx.scrollHeight > lx.clientHeight + 2) lx.classList.add('sm'); if (s.k === 'regle' && lx.scrollHeight > lx.clientHeight + 2) ms.hidden = true; swapIn(lx);
    prev.disabled = !n; next.textContent = btn; next.classList.toggle('pri', !quietBtn); next.onclick = act; $('#board', root).classList.toggle('mine', !!ask);
    bar(); XS.available(!ask && s.k !== 'fin', ask ? 'Cherche d\'abord. L\'explorateur s\'ouvre après ta réponse.' : 'Reviens à une position pour l\'explorer.');
  }
  /** L'avancée : un trait par idée. */
  function bar() {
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
  ms.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (!b) return; film?.(); if (ask && +b.dataset.k! > cut) return; stop(); show(+b.dataset.k!, true, false); };
  lx.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-g]'); if (!b) return; if (b.dataset.go) go(+b.dataset.go); else { pick = +b.dataset.g!; const l = lx.querySelector('.lgs')?.scrollLeft ?? 0; screen(false); const g = lx.querySelector('.lgs'); if (g) g.scrollLeft = l; } };
  const keys = (e: KeyboardEvent) => { if (XS.active()) return; if (e.key === 'ArrowRight') next.click(); else if (e.key === 'ArrowLeft') prev.click(); };
  window.addEventListener('keydown', keys); open(true);
  return () => { stop(); XS.destroy(); window.removeEventListener('keydown', keys); board.destroy(); };
}
