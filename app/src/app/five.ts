/**
 * La séance courte, la même partout : cinq positions tirées de tes parties, une question à la fois sous un échiquier qui ne bouge pas,
 * la réponse expliquée, puis le bilan. « À toi de jouer » (atoi.ts) et « À lui de jouer » (calm.ts) disent seulement ce qu'ils demandent.
 */
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import type { Fault } from '../core/analysis';
import { evId } from '../core/journal';
import { schedulePos } from '../core/schedule';
import { Board } from '../ui/board';
import { SFX } from '../ui/sound';
import { coachSay, coachUnderBoard, type Mood } from '../ui/coach';
import { $, esc, icon, plural } from '../ui/dom';
import { syncSoon } from './api';
import { explorerSlot } from './explorer';
import { gameUrl } from './games';
import { logEvents, markActive, save, store } from './store';

export interface Ask {
  /** Ce qu'on voit d'abord, et le coup qui s'y joue tout seul avant la question. */
  from: string; intro?: Move | null;
  /** La position de la question, et le coup attendu. */
  fen: string; want: string;
  /** Un autre coup qui convient. */
  ok?: (uci: string) => boolean;
  sub: string; why: string; miss: (m: Move) => [string, string];
  /** L'explication, une fois trouvé ou montré : `mine` est le coup joué quand ce n'est pas `want`. */
  after: (mine: Move | null) => string;
  lines: { label: string; sans: string[] }[]; peek: string;
}
export interface Five { name: string; lead: string; key: (id: string) => string; pick: () => Fault[]; ask: (f: Fault) => Ask | null; left: () => number; url: string }
/** Les séances en cours, une par exercice : on les retrouve en revenant d'une partie. */
const live = new Map<string, { ids: string[]; i: number; clean: number }>();

export function mountFive(root: HTMLElement, P: Five, back: string, header: (sub: string, count: string) => void): () => void {
  const byId = new Map(store.faults.map(f => [f.id, f])); let S = live.get(P.url)!;
  if (!S || S.i >= S.ids.length || !S.ids.every(id => byId.has(id))) live.set(P.url, S = { ids: P.pick().map(f => f.id), i: 0, clean: 0 });
  if (!S.ids.length) { live.delete(P.url); root.innerHTML = `<section class="empty"><p>Les positions arrivent dès que tes parties sont analysées, chaque nuit.</p><a class="btn pri block" href="${back}">Retour</a></section>`; return () => { /* rien à nettoyer */ }; }
  root.innerHTML = `<div class="trainer"><div class="tboard"><div id="board"></div></div>
    <div class="tside"><div id="ex"><div class="coach" id="coach" aria-live="polite"></div><div class="actions" id="actions"></div></div><div id="xp" hidden></div></div></div>`;
  const coach = $('#coach', root), actions = $('#actions', root); coachUnderBoard($('.trainer', root), coach);
  const say = (mood: Mood, html: string) => { coach.innerHTML = coachSay(mood, html); };
  let F: Fault, Q: Ask, last: Move | null = null, game = new Chess(), tries = 0, hints = 0, over = true, wait = 0;
  const xa = () => XS.active();
  const board = new Board($('#board', root), { movable: () => xa() ? xa()!.movable() : over ? null : game.turn(), onMove: m => xa() ? xa()!.onMove(m) : attempt(m) });
  const XS = explorerSlot(board, () => $('#ex', root), () => $('#xp', root), () => ({ fen: Q.fen, orient: F.side, lines: Q.lines }), () => board.set(game, F.side, last));

  function load() {
    if (S.i >= S.ids.length) return finish();
    F = byId.get(S.ids[S.i])!; const q = P.ask(F); if (!q) { S.i++; return load(); } Q = q;
    tries = hints = 0; XS.available(false, Q.peek); header(Q.sub, `${S.i + 1} sur ${S.ids.length}`);
    // le coup d'avant se joue sous tes yeux, puis c'est la question
    const ask = () => { game = new Chess(Q.fen); last = Q.intro ?? null; board.set(game, F.side, last, !!Q.intro); over = false; };
    over = true; clearTimeout(wait); game = new Chess(Q.from); last = null; board.set(game, F.side); if (Q.intro) wait = window.setTimeout(ask, 450); else ask();
    say('idle', `<p class="lead"><i class="stm ${Q.fen.split(' ')[1]}"></i>${P.lead}</p><p class="why">${Q.why}</p>`);
    actions.className = 'actions duo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bSol">Solution</button>`;
    $('#bHint', actions).onclick = () => { if (over) return; hints++; board.hint(hints > 1 ? [Q.want.slice(0, 2), Q.want.slice(2, 4)] : [Q.want.slice(0, 2)]); };
    $('#bSol', actions).onclick = () => { if (!over) reveal(null); };
  }
  function attempt(m: Move) {
    tries++; const u = uciOf(m); if (u === Q.want || Q.ok?.(u)) return reveal(u);
    board.set(game, F.side, last); board.flash(m.to, 'bad'); const [a, b] = Q.miss(m); say('oops', `<p class="lead bad">${esc(a)}</p><p>${esc(b)}</p>`);
  }
  function reveal(uci: string | null) {
    over = true; const clean = !!uci && tries === 1 && !hints, t = Date.now(), key = P.key(F.id), n = game.moveNumber(), w = game.turn() === 'w';
    last = tryMove(game, uciToObj(uci ?? Q.want)); board.set(game, F.side, last, true); if (last) board.flash(last.to, 'good');
    store.state.fault[key] = schedulePos(store.state.fault[key], !uci ? 'fail' : clean ? 'good' : 'ok', Math.max(1, tries)); if (clean) S.clean++;
    void logEvents([{ id: evId(t), t, k: fenKey(Q.fen), uci: Q.want, r: !uci ? 0 : clean ? 2 : 1, src: 'faute', ref: key }]); markActive(); save(); S.i++;
    say(uci ? 'happy' : 'talk', `<p class="lead">${uci ? `<span class="okb">${icon('check')}</span>` : ''}${n}${w ? '.' : '…'}${esc(last?.san ?? '')}${clean ? '<span class="tag ok">du premier coup</span>' : ''}</p>${Q.after(uci && uci !== Q.want ? last : null)}
      <div class="ingame"><p class="odds"><span>Tes chances</span><b>${Math.round(F.played.wp_before)} %</b>${icon('arrow')}<b class="down">${Math.round(F.played.wp_after)} %</b></p></div>`);
    actions.innerHTML = `<button class="btn pri" id="bNext">${S.i < S.ids.length ? 'Suivante' : 'Terminer'}</button>${store.games.some(x => x.id === F.game) ? `<a class="btn" href="${gameUrl(F.game, F.ply + 1, `${P.url}${P.url.includes('?') ? '&' : '?'}r=${encodeURIComponent(back)}`)}">Voir la partie</a>` : ''}`;
    $('#bNext', actions).onclick = load; XS.available(true);
  }
  function finish() {
    const n = S.ids.length, left = P.left(); live.delete(P.url); SFX.done(); syncSoon(); header('', ''); XS.destroy();
    root.innerHTML = `<div class="endwrap"><section class="endcard"><h1>${S.clean} sur ${n} du premier coup</h1><p>${left ? `Encore ${plural(left, 'position')} de tes parties que tu n'as pas vue${left > 1 ? 's' : ''}.` : 'Tu les as toutes vues. Celles que tu as ratées reviendront.'}</p>
      <div class="row"><button class="btn pri" id="bAgain">${left >= n ? `Encore ${n}` : 'Continuer'}</button><a class="btn" href="${back}">Terminer</a></div></section></div>`;
    $('#bAgain', root).onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  load();
  return () => { clearTimeout(wait); XS.destroy(); board.destroy(); syncSoon(); };
}
