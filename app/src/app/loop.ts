/**
 * La boucle, un seul écran d'exercice pour toute l'app : cinq positions tirées de tes parties, une question à la fois sous un échiquier
 * qui ne bouge pas, la réponse expliquée, puis le bilan. Deux questions possibles : « À toi de jouer » (mieux que ton coup) et « À lui de
 * jouer » (son coup, juste après ta gaffe). Dans les cinq du moment, deux positions n'ont rien de spécial, et la question ne le dit pas. Le choix des positions est dans core/loop.ts.
 */
import { playedDays } from './debrief';
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import type { Fault } from '../core/analysis';
import { afterFault, calmWhy, quietReply } from '../core/calm';
import { fits, isEarly } from '../core/early';
import { evId } from '../core/journal';
import { loopSet, mixCalm, posKey, type Pos } from '../core/loop';
import CALMES from '../data/calmes.json';
import { reasonOf } from '../core/reason';
import { told } from '../core/coach';
import { rich } from '../ui/notation';
import { schedulePos, type PosResult } from '../core/schedule';
import { themeHint } from '../core/wood';
import type { VsKey } from '../core/versus';
import { Board } from '../ui/board';
import { SFX } from '../ui/sound';
import { coachUnderBoard } from '../ui/coach';
import { $, plural, esc, icon } from '../ui/dom';
import { countUp, nudge } from '../ui/motion';
import { syncSoon } from './api';
import { CURVE_INK, curveOf } from './debrief';
import { mountReadout } from './readout';
import { myWp } from '../core/stats';
import { explorerSlot, sanTokens } from './explorer';
import { gameUrl, retryFault } from './games';
import { familyNameOf, openingOfGame, slipsIn } from './openings';
import { logEvents, markActive, save, store } from './store';

interface Ask {
  title: string;
  /** Ce qu'on voit d'abord, et le coup qui s'y joue tout seul avant la question. */
  from: string; intro: Move | null;
  /** La position de la question, le coup attendu, et les autres coups qui conviennent. */
  fen: string; want: string; ok: (uci: string) => boolean;
  sub: string; why: string; miss: (m: Move) => [string, string];
  /** L'explication, une fois trouvé ou montré : `other` est le coup joué quand ce n'est pas `want`. */
  after: (other: Move | null) => string;
  lines: { label: string; sans: string[] }[];
  show: Scene[];
  /** La question à se poser, sans rien montrer : le premier indice. */
  think: string;
}
/** Une suite à rejouer sous tes yeux depuis la position de la faute, et ce qu'on en retient. */
interface Scene { title: string; sans: string[]; end: string }
/** Ce que le coach en a écrit : la raison en deux mots, pourquoi mon coup coûte, puis ce que fait le bon. */
const said = (f: Fault) => { const t = told(f.fen, f.played.uci); return t && t.b === f.best.uci ? `<div class="told"><p>${rich(t.mal)}</p><p>${rich(t.bon)}</p></div>` : ''; };
const up = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const num = (n: number, w: boolean, s: string) => esc(`${n}${w ? '.' : '…'}${s}`);

/** Son coup : la position part juste après ta gaffe, vue de ton côté comme en partie. */
function askLui(f: Fault): Ask | null {
  const a = afterFault(f), san = quietReply(f), m = a && san ? tryMove(new Chess(a.fen), san) : null; if (!a || !san || !m) return null;
  const mine = (s: string) => num(f.move_no, f.side === 'w', s), real = store.games.find(x => x.id === f.game)?.sans[f.ply + 1];
  return { title: 'À lui de jouer', from: f.fen, intro: a.move, fen: a.fen, want: uciOf(m), ok: () => false, sub: 'Erreurs', why: `Tu viens de te tromper avec ${mine(f.played.san)}. Mets-toi à sa place : quel coup ${f.side === 'w' ? 'noir' : 'blanc'} te punit ? Ni échec, ni prise.`,
    miss: x => [`${x.san} ${x.captured ? 'est une prise' : x.san.includes('+') ? 'est un échec' : 'ne suffit pas'}`, x.captured || x.san.includes('+') ? 'Cherche un coup calme, qui crée une menace.' : 'Que pourrait-il attaquer, ou préparer, en un coup ?'],
    after: () => said(f) || `<p class="punch">${esc(/^Il /.test(calmWhy(f)) ? calmWhy(f) : up(reasonOf(f)?.you ?? calmWhy(f)))}</p><p>Il fallait jouer ${mine(f.best.san)}.${real ? (real.replace(/[+#]/g, '') === san ? ' Dans la partie, il l\'a trouvé.' : ' Dans la partie, il ne l\'a pas vu.') : ''}</p>`,
    think: 'Quelle pièce viens-tu d\'affaiblir ? Cherche le coup qui la vise, sans échec ni prise.', show: demo(f), lines: [{ label: 'Son coup', sans: sanTokens(f.played.refut) }] };
}
/** Le coup adverse qui mène à la position, et la position d'avant. */
function before(f: Fault): { from: string; intro: Move | null } {
  const g = store.games.find(x => x.id === f.game), c = new Chess(); if (g) for (const s of g.sans.slice(0, f.ply - 1)) if (!tryMove(c, s)) return { from: f.fen, intro: null };
  const from = c.fen(), intro = g && f.ply ? tryMove(c, g.sans[f.ply - 1]) : null; return intro ? { from, intro } : { from: f.fen, intro: null };
}
/** Ce que « Montre-moi » joue sur l'échiquier : ton coup et sa punition, puis le bon coup et ce qu'il rapporte. */
function demo(f: Fault): Scene[] {
  const R = reasonOf(f); if (!R) return [];
  return [...(R.you ? [{ title: 'Ton coup', sans: R.youLine, end: up(R.you) }] : []), ...(R.best ? [{ title: 'Le bon coup', sans: R.bestLine, end: up(R.best) }] : [])];
}
/** Les positions tranquilles (nemesis/calmes.py), sous la forme d'une faute : tout l'écran sait déjà les lire. `good` : tous les coups qui conviennent. */
const calmes = (): Fault[] => CALMES.map(c => { const g = new Chess(c.fen), m = tryMove(g, c.moi)!, b = tryMove(new Chess(c.fen), c.best)!, move = { score: '', desc: '', suite: '', reply: null };
  return { id: `${c.g}:${c.i}`, game: c.g, fen: c.fen, side: c.w ? 'w' : 'b', ply: c.i, theme: '', phase: '', mat: 0, opp: c.opp, date: '', result: '', move_no: Math.floor(c.i / 2) + 1, opening: '', good: c.ok,
    best: { ...move, san: b.san, uci: uciOf(b) }, played: { san: m.san, uci: uciOf(m), score: '', wp_before: c.wp, wp_after: c.wp, refut: '' } }; });
/** Rien à trouver : tout coup qui ne lâche rien convient. */
function askCalme(f: Fault): Ask {
  const c = CALMES.find(x => `${x.g}:${x.i}` === f.id)!, w = f.side === 'w';
  return { title: 'À toi de jouer', from: c.avant, intro: tryMove(new Chess(c.avant), c.il), fen: f.fen, want: f.played.uci, ok: u => c.ok.includes(u), sub: 'Erreurs', why: MIXED,
    miss: x => [`${x.san} affaiblit ta position`, 'Rien ne pressait. Quel coup ne lâche rien ?'],
    after: other => `<p class="punch">Rien à craindre ici.</p><p>${c.ok.length} coups conviennent${other ? `. Dans la partie, tu avais joué ${num(f.move_no, w, f.played.san)}` : ''}.</p>`,
    think: 'Que menace son dernier coup ? Si ce n’est rien, améliore ta pièce la moins utile.', show: [], lines: [{ label: 'Dans la partie', sans: [f.played.san] }] };
}
const MIXED = 'Un piège, ou rien ? Joue comme en partie.';
/** Ton coup : trouver mieux que ce que tu as joué. Mêlée à des positions tranquilles, elle ne dit pas qu'il y a quelque chose à trouver. */
function askToi(f: Fault, mixed: boolean): Ask {
  const { from, intro } = before(f), w = f.side === 'w', re = sanTokens(f.played.refut)[0], early = isEarly(f), name = early ? familyNameOf(openingOfGame(f.game)) : '', at = f.played.wp_before;
  const R = reasonOf(f);
  return { title: 'À toi de jouer', from, intro, fen: f.fen, want: f.best.uci, ok: u => fits(f, u), sub: name || 'Erreurs',
    why: mixed ? MIXED : `Dans la partie, tu as joué ${num(f.move_no, w, f.played.san)}. Trouve mieux.`,
    miss: x => x.from + x.to === f.played.uci.slice(0, 4) ? [`${x.san} est le coup de la partie`, re ? `Il répond ${re}. Trouve mieux.` : 'Trouve mieux.'] : [`Il y a mieux que ${x.san}`, early ? 'Que veut-il faire ? Quelle pièce n\'est pas encore sortie ?' : themeHint(f.theme)],
    after: other => { if (!other) { const t = said(f); if (t) return t; } const mine = num(f.move_no, w, f.played.san), lose = R?.you ? `Avec ${mine}, ${esc(R.you)}` : '';
      return other ? `<p class="punch">Aussi bon que ${num(f.move_no, w, f.best.san)}.</p>${lose ? `<p>${lose}</p>` : ''}` : R?.best ? `<p class="punch">${esc(up(R.best))}</p>${lose ? `<p>${lose}</p>` : ''}` : lose ? `<p class="punch">${lose}</p><p>Ce coup l'évite.</p>` : `<p class="punch">Rien à gagner tout de suite, mais ce coup garde tes ${Math.round(at)} %.</p>`; },
    think: early ? 'Que veut-il faire avec son dernier coup ? Et quelle pièce à toi n\'est pas encore sortie ?' : themeHint(f.theme), show: demo(f),
    lines: [{ label: 'Le bon coup', sans: [f.best.san, ...sanTokens(f.best.suite)] }, { label: 'Ton coup dans la partie', sans: [f.played.san, ...sanTokens(f.played.refut)] }] };
}
/** Garde une réponse : la date où la position revient, et une ligne au journal. */
export function record(p: Pos, fen: string, uci: string, res: PosResult, tries = 1): void {
  const t = Date.now(), key = posKey(p); store.state.fault[key] = schedulePos(store.state.fault[key], res, Math.max(1, tries));
  void logEvents([{ id: evId(t), t, k: fenKey(fen), uci, r: res === 'fail' ? 0 : res === 'good' ? 2 : 1, src: 'faute', ref: key }]); markActive(); save();
}

/** Ton Elo du moment : c'est lui qui dit quelles positions sont à ta portée. */
export const myElo = () => store.games.reduce<{ t: number; e: number }>((a, g) => g.tc === 'rapid' && g.myElo && g.t > a.t ? { t: g.t, e: g.myElo } : a, { t: 0, e: 1900 }).e;
/** Ce qu'on demande : une ouverture, un axe du radar, des coups précis (`partie:demi-coup`), ou rien (l'app choisit). */
export interface Scope { axis?: VsKey; sys?: string; ids?: string[] }
export function pick(s: Scope, n?: number): Pos[] {
  if (s.ids) return s.ids.flatMap(id => { const k = id.lastIndexOf(':'), f = store.faults.find(x => x.id === id) ?? retryFault(id.slice(0, k), +id.slice(k + 1)); return f ? [{ f, k: 'toi' as const }] : []; });
  const free = !s.axis && !s.sys && !n, set = loopSet(s.sys ? slipsIn(s.sys) : store.faults, store.state.fault, { elo: myElo(), axis: s.axis, mine: !!s.sys, group: f => openingOfGame(f.game) && familyNameOf(openingOfGame(f.game)) }, n);
  return free ? mixCalm(set, calmes(), round()) : set;
}
/** Le numéro de la séance, pour que les positions tranquilles tournent. */
const ROUND = 'cd_calmes', round = () => { try { return +(localStorage.getItem(ROUND) ?? 0) || 0; } catch { return 0; } }, nextRound = () => { try { localStorage.setItem(ROUND, String(round() + 1)); } catch { /* tant pis : les mêmes reviendront */ } };
export const loopUrl = (s: Scope, back: string) => `#/jouer?${new URLSearchParams({ ...(s.axis ? { a: s.axis } : {}), ...(s.sys ? { o: s.sys } : {}), ...(s.ids ? { f: s.ids.join(',') } : {}), r: back })}`;

/** « Ansibal, llolosi et 3 autres ». */
const names = (L: string[], max = 2) => { const N = [...new Set(L)], r = N.length - max; return r > 1 ? `${N.slice(0, max).join(', ')} et ${r} autres` : N.length > 1 ? `${N.slice(0, -1).join(', ')} et ${N[N.length - 1]}` : N[0] ?? ''; };
/** Les erreurs de ces parties-là que je peux retrouver ; cinq au plus. */
const playable = (games: string[]) => { const G = new Set(games); return loopSet(store.faults.filter(f => G.has(f.game)), store.state.fault, { elo: myElo(), group: f => openingOfGame(f.game) && familyNameOf(openingOfGame(f.game)) }).filter(p => p.k === 'toi'); };
/** Le bouton de la carte des défaites. Il ne promet que ce qu'il lance : les erreurs de ces parties, ou, s'il n'en reste pas, des plus anciennes. */
export function rematch(games: string[], back: string): string {
  const L = playable(games), old = !L.length; return old && !pick({}).length ? '' : `<a class="btn ${old ? '' : 'pri '}block" href="${loopUrl(old ? {} : { ids: L.map(p => p.f.id) }, back)}">${old ? 'Rejouer d’anciennes erreurs' : L.length > 1 ? `Rejouer tes ${L.length} erreurs` : 'Rejouer ton erreur'}</a>`;
}
/** Le mode Erreurs, aujourd'hui : celles de la dernière journée tant qu'il en reste, sinon les cinq du moment. */
export function errorsToday(back: string): { now: string; href: string; fresh: boolean } | null {
  const day = playedDays()[0] ?? [], L = playable(day.filter(g => g.res !== 'W').map(g => g.id)); if (L.length >= 2) return { now: `${L.length} de ta dernière journée`, href: loopUrl({ ids: L.map(p => p.f.id) }, back), fresh: true };
  const A = pick({}); return A.length ? { now: plural(A.length, 'position'), href: loopUrl({}, back), fresh: false } : null;
}

/** Les séances en cours : on les retrouve en revenant d'une partie. */
interface Live { set: Pos[]; i: number; clean: number; missed: Pos[]; /** Le résultat de chaque position, dans l'ordre. */ out: PosResult[]; /** Les secondes du premier coup, quand il était faux et qu'il y avait un piège. */ fast: number[]; /** La réponse donnée à la dernière position, et si l'on est parti voir la partie : on la retrouve en revenant. */ said?: { uci: string | null; clean: boolean }; away?: boolean }
const live = new Map<string, Live>();

export function mountLoop(root: HTMLElement, scope: Scope, back: string, header: (title: string, sub: string, count: string) => void): () => void {
  const id = JSON.stringify(scope); let S = live.get(id)!; if (!S || (S.i >= S.set.length && !S.away)) live.set(id, S = { set: pick(scope), i: 0, clean: 0, missed: [], out: [], fast: [] });
  if (!S.set.length) { live.delete(id); root.innerHTML = `<section class="empty"><p>${scope.axis || scope.sys ? 'Aucune position ici pour l\'instant. Elles viennent de tes prochaines parties.' : 'Les positions arrivent dès que tes parties sont analysées.'}</p><a class="btn pri block" href="${back}">Retour</a></section>`; return () => { /* rien à nettoyer */ }; }
  root.innerHTML = `<div class="trainer"><div class="tboard"><div id="board"></div></div>
    <div class="tside"><div id="ex"><div class="coach" id="coach" aria-live="polite"></div><div class="actions" id="actions"></div></div><div id="xp" hidden></div></div></div>`;
  const coach = $('#coach', root), actions = $('#actions', root), R = mountReadout(coach); coachUnderBoard($('.trainer', root), coach);
  const mine = (on: boolean) => $('#board', root).classList.toggle('mine', on);   // le cadre jaune : c'est à toi
  let P: Pos, F: Fault, Q: Ask, last: Move | null = null, game = new Chess(), tries = 0, hints = 0, over = true, wait = 0, playing = 0, t0 = 0;
  const mixed = S.set.some(p => p.k === 'calme');
  /** Où l'on en est : un point par position, vert ou rouge une fois répondue. */
  const pips = (i: number, pop = -1) => `<span class="pips" role="img" aria-label="${i + 1} sur ${S.set.length}">${S.set.map((_, k) => `<i class="${S.out[k] ? (S.out[k] === 'fail' ? 'bad' : 'ok') : k === i ? 'cur' : ''}${k === pop ? ' pop' : ''}"></i>`).join('')}</span>`;
  const xa = () => XS.active();
  const board = new Board($('#board', root), { movable: () => xa() ? xa()!.movable() : over ? null : game.turn(), onMove: m => xa() ? xa()!.onMove(m) : attempt(m),
    // rien ne reste muet : la mauvaise couleur, ou un échiquier fermé, se dit
    onDead: (_, side) => { if (xa()) return; if (side) { board.only(side); R.say(`<i class="stm ${side}"></i>${P.k === 'lui' ? 'C\'est à lui de jouer' : 'À toi de jouer'}`, `<span>Bouge une pièce ${side === 'w' ? 'blanche' : 'noire'}.${P.k === 'lui' ? ' Trouve le coup qui te punit.' : ''}</span>`); } else if (!playing) nudge(actions.querySelector('.btn.pri')); } });
  const XS = explorerSlot(board, () => $('#ex', root), () => $('#xp', root), () => ({ fen: Q.fen, orient: F.side, lines: Q.lines }), () => board.set(game, F.side, last));

  /** La position `i` devient la question en cours ; faux si on ne sait pas la poser. */
  const take = (i: number) => { P = S.set[i]; F = P.f; const q = P.k === 'lui' ? askLui(F) : P.k === 'calme' ? askCalme(F) : askToi(F, mixed); if (q) { Q = q; header(`Contre ${F.opp}`, Q.sub, S.set.length > 1 ? pips(i) : ''); } return !!q; };
  function load() {
    stop(); if (S.i >= S.set.length) return finish(); if (!take(S.i)) { S.i++; return load(); }
    tries = hints = 0; XS.available(false, 'Trouve le coup, ou affiche la solution, pour explorer la position.');
    // le coup d'avant se joue sous tes yeux, puis c'est la question
    const ask = () => { game = new Chess(Q.fen); last = Q.intro; board.set(game, F.side, last, !!Q.intro); over = false; t0 = Date.now(); mine(true); if (P.k === 'lui') setTimeout(() => board.only(game.turn()), 260); };
    over = true; mine(false); clearTimeout(wait); game = new Chess(Q.from); last = null; board.set(game, F.side); if (Q.intro) wait = window.setTimeout(ask, 450); else ask();
    // pendant la question, pas de nombre. Une fois trouvé : « à toi » part de ce que la partie est devenue et remonte ; « à lui », le nombre se tait, sinon trouver ressemblerait à perdre
    path(); R.number(false); R.say(`<i class="stm ${Q.fen.split(' ')[1]}"></i>${Q.title}`, `<span>${Q.why}</span>`);
    actions.className = 'actions duo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bSol">Solution</button>`;
    $('#bHint', actions).onclick = () => { if (over) return; hints++; if (hints === 1) R.say('Un indice', `<span>${esc(Q.think)}</span>`); else board.hint(hints > 2 ? [Q.want.slice(0, 2), Q.want.slice(2, 4)] : [Q.want.slice(0, 2)]); $('#bHint', actions).innerHTML = `${icon('bulb')}${['', 'La pièce', 'La case', 'La case'][Math.min(3, hints)]}`; };
    $('#bSol', actions).onclick = () => { if (!over) reveal(null); };
  }
  function attempt(m: Move) {
    tries++; const u = uciOf(m); if (u === Q.want || Q.ok(u) || m.san.includes('#')) return reveal(u);
    if (tries === 1 && !hints && P.k === 'toi') S.fast.push((Date.now() - t0) / 1000);
    board.set(game, F.side, last); board.refuse(m); const [a, b] = Q.miss(m); R.say(esc(a), `<span>${esc(b)}</span>`, 'bad');
  }
  /** La courbe de cette partie jusqu'au coup de la question. */
  const path = () => { const g = store.games.find(x => x.id === F.game), w = g && myWp(g); R.start(w ? w.slice(0, F.ply + 1) : [], F.played.wp_before, F.played.wp_after); };
  function reveal(uci: string | null) {
    const clean = !!uci && tries === 1 && !hints; if (P.k !== 'calme') record(P, Q.fen, Q.want, !uci ? 'fail' : clean ? 'good' : 'ok', tries); if (clean) S.clean++; if (!uci && P.k !== 'calme') S.missed.push(P); S.out.push(!uci ? 'fail' : clean ? 'good' : 'ok'); S.i++; if (S.set.length > 1) header(`Contre ${F.opp}`, Q.sub, pips(S.i - 1, S.i - 1));
    S.said = { uci, clean }; answer(uci, clean, true); if (S.set.length === 1) syncSoon();
  }
  /** La réponse, expliquée : ce que fait le bon coup, ce que coûtait le tien, et « Montre-moi » qui joue les deux sur l'échiquier. */
  function answer(uci: string | null, clean: boolean, fresh: boolean) {
    over = true; mine(false); game = new Chess(Q.fen); const n = game.moveNumber(), w = game.turn() === 'w', more = S.i < S.set.length, one = S.set.length === 1, known = !scope.ids && store.games.some(x => x.id === F.game);
    last = tryMove(game, uciToObj(uci ?? Q.want)); board.set(game, F.side, last, fresh); if (last && fresh) { if (uci) P.k === 'calme' ? board.flash(last.to, 'good') : board.cheer(last.to); else board.flash(last.to, 'good'); }
    const end = () => P.k === 'lui' ? 'you' as const : 'best' as const, tell = () => R.say(`${num(n, w, last?.san ?? '')}${uci ? `<span class="won1">${P.k === 'lui' ? 'bien vu' : P.k === 'calme' ? 'solide' : (Q.want === uci && told(F.fen, F.played.uci)?.b === uci && told(F.fen, F.played.uci)!.cle.toLowerCase()) || 'repris'}</span>` : ''}`, `${Q.after(uci && uci !== Q.want ? last : null)}${known ? `<a class="togame" href="${gameUrl(F.game, F.ply + 1, loopUrl(scope, back))}">Voir la partie</a>` : ''}`);
    if (!fresh) path(); R.number(P.k === 'toi'); if (fresh && P.k === 'toi') R.go('you', 0); tell(); R.go(end(), fresh ? 1100 : 0); coach.onclick = e => { if ((e.target as HTMLElement).closest('.togame')) S.away = true; };
    actions.className = 'actions duo'; actions.innerHTML = `${one ? `<a class="btn pri" href="${back}">Terminer</a>` : `<button class="btn pri" id="bNext">${more ? 'Suivante' : 'Terminer'}</button>`}${Q.show.length ? '<button class="btn" id="bShow">Montre-moi</button>' : ''}`;
    const next = actions.querySelector<HTMLButtonElement>('#bNext'), show = actions.querySelector<HTMLButtonElement>('#bShow'); if (next) next.onclick = load; XS.available(true);
    if (show) show.onclick = () => { const rest = () => { stop(); show.textContent = 'Montre-moi'; XS.available(true); board.set(game, F.side, last); tell(); R.go(end(), 500); }; if (playing) return rest(); show.textContent = 'Arrêter'; XS.available(false); watch(Q.show, rest); };
  }
  const stop = () => { clearTimeout(playing); playing = 0; };
  /** Joue les suites l'une après l'autre, coup par coup, avec ce qu'il faut en retenir à la fin de chacune. */
  function watch(L: Scene[], done: () => void) {
    let k = 0, i = -1, g = new Chess(F.fen), first = '';
    const step = () => {
      const x = L[k]; if (!x) return done(); const later = (ms: number) => { playing = window.setTimeout(step, ms); };
      if (i < 0) { g = new Chess(F.fen); board.set(g, F.side); R.go('fork', 450); R.say(x.title, '<p>&nbsp;</p>'); i = 0; return later(650); }
      const n = g.moveNumber(), w = g.turn() === 'w', m = i < x.sans.length ? tryMove(g, x.sans[i]) : null;
      if (m) { board.set(g, F.side, m, true); if (!i) { first = num(n, w, m.san); R.go(x.title === 'Le bon coup' ? 'best' : 'you'); } i++; const end = i >= x.sans.length; if (end) board.flash(m.to, k || x.title === 'Le bon coup' ? 'good' : 'bad'); R.say(`${x.title} : ${first}`, `<p${end ? ' class=\"punch\"' : ''}>${end ? esc(x.end) : i > 1 ? num(n, w, m.san) : '&nbsp;'}</p>`); if (end) { k++; i = -1; return later(2300); } return later(900); }
      k++; i = -1; later(0);
    };
    step();
  }
  function finish() {
    nextRound(); const n = S.set.length, ko = S.out.filter(r => r === 'fail').length, quick = S.fast.length ? Math.round([...S.fast].sort((a, b) => a - b)[Math.floor(S.fast.length / 2)]) : 0, left = S.missed.map(p => p.f), k = left.length, tiles = S.out.map((r, i) => { const f = S.set[i]?.f, g = f && store.games.find(x => x.id === f.game), w = g && myWp(g); if (!f) return ''; const h = w ? w.slice(0, f.ply + 1) : [f.played.wp_before, f.played.wp_before], to = r !== 'fail' && S.set[i].k === 'toi' ? f.played.wp_before : f.played.wp_after, m = Math.max(3, Math.round(h.length * .3));
      return `<span class="dyg" style="--i:${i}">${curveOf([...h, ...Array.from({ length: m }, (_, j) => f.played.wp_before + (to - f.played.wp_before) * Math.min(1, (j + 1) / 2))], h.length + m - 1)}<small class="${r}">${icon(r === 'fail' ? 'close' : 'check')}<span>${esc(f.opp)}</span></small></span>`; }).join(''); live.delete(id); SFX.recap(S.out.map(r => r !== 'fail')); syncSoon(); header('Terminé', '', ''); XS.destroy();
    root.innerHTML = `<div class="endwrap"><section class="endcard">${CURVE_INK}<div class="dyc endc" aria-hidden="true">${tiles}</div><h1><span id="cnt">${n - ko}</span> ${mixed ? (n - ko > 1 ? 'bien jouées' : 'bien jouée') : n - ko > 1 ? 'retrouvées' : 'retrouvée'} sur ${n}</h1><p>${quick && quick <= 12 && !scope.ids ? `${S.fast.length > 1 ? `Tes ${S.fast.length} premiers coups faux sont partis` : 'Ton premier coup faux est parti'} en ${quick} seconde${quick > 1 ? 's' : ''}.` : k ? `${esc(names(left.map(f => f.opp)))} t’échappe${new Set(left.map(f => f.opp)).size > 1 ? 'nt' : ''} encore.` : S.clean === n ? 'Toutes du premier coup.' : 'Plus aucune ne t’échappe.'}</p>
      <div class="row">${k ? `<a class="btn pri" href="${loopUrl({ ids: left.map(f => f.id) }, back)}">Retenter ${k > 1 ? `les ${k}` : 'contre lui'}</a>` : scope.ids ? '' : '<button class="btn pri" id="bAgain">Cinq autres</button>'}<a class="btn${!k && scope.ids ? ' pri' : ''}" href="${back}">Terminer</a></div></section></div>`;
    countUp($('#cnt', root), 0, n - ko, 700); const again = root.querySelector<HTMLButtonElement>('#bAgain'); if (again) again.onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  // de retour de la partie : on retrouve sa réponse, pas la question suivante
  if (S.away && S.said && S.i && take(S.i - 1)) { S.away = false; answer(S.said.uci, S.said.clean, false); } else { S.away = false; load(); }
  return () => { clearTimeout(wait); stop(); R.stop(); XS.destroy(); board.destroy(); syncSoon(); };
}
