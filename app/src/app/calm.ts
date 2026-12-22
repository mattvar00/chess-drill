/**
 * « À lui de jouer » : la position juste après une de tes gaffes, vue de ton côté comme en partie. Tu joues le coup de l'adversaire,
 * un coup calme qui te punissait. Cinq positions, puis le bilan. Voir core/calm.ts pour le choix des positions.
 */
import { Chess, fenKey, tryMove, uciOf, type Move } from '../core/chess';
import type { Fault } from '../core/analysis';
import { SET, afterFault, calmKey, calmLeft, calmSet, calmWhy, quietReply } from '../core/calm';
import { evId } from '../core/journal';
import { schedulePos } from '../core/schedule';
import { Board } from '../ui/board';
import { SFX } from '../ui/sound';
import { coachSay, coachUnderBoard, type Mood } from '../ui/coach';
import { $, esc, icon, plural } from '../ui/dom';
import { syncSoon } from './api';
import { explorerSlot, sanTokens } from './explorer';
import { gameUrl } from './games';
import { logEvents, markActive, save, store } from './store';

/** Séance en cours : elle reprend où elle en était quand on revient de la partie. */
let cur: { ids: string[]; i: number; clean: number } | null = null;

export function mountCalm(root: HTMLElement, back: string, header: (sub: string, count: string) => void): () => void {
  const byId = new Map(store.faults.map(f => [f.id, f]));
  if (!cur || cur.i >= cur.ids.length || !cur.ids.every(id => byId.has(id))) cur = { ids: calmSet(store.faults, store.state.fault).map(f => f.id), i: 0, clean: 0 };
  const S = cur;
  if (!S.ids.length) { root.innerHTML = `<section class="empty"><p>Les positions arrivent dès que tes parties sont analysées, chaque nuit.</p><a class="btn pri block" href="${back}">Retour</a></section>`; return () => {}; }
  root.innerHTML = `<div class="trainer"><div class="tboard"><div id="board"></div></div>
    <div class="tside"><div id="ex"><div class="coach" id="coach" aria-live="polite"></div><div class="actions" id="actions"></div></div><div id="xp" hidden></div></div></div>`;
  const coach = $('#coach', root), actions = $('#actions', root); coachUnderBoard($('.trainer', root), coach);
  const say = (mood: Mood, html: string) => { coach.innerHTML = coachSay(mood, html); };
  let F: Fault, want = '', wantUci = '', fen = '', mine: Move | null = null, last: Move | null = null, game = new Chess(), tries = 0, hints = 0, over = true, wait = 0;
  const him = () => (F.side === 'w' ? 'b' : 'w'), num = (san: string, his: boolean) => { const w = (F.side === 'w') !== his; return `${F.move_no + (his && w ? 1 : 0)}${w ? '.' : '…'}${san}`; };
  const xa = () => XS.active();
  const board = new Board($('#board', root), { movable: () => xa() ? xa()!.movable() : over ? null : him(), onMove: m => xa() ? xa()!.onMove(m) : attempt(m) });
  const XS = explorerSlot(board, () => $('#ex', root), () => $('#xp', root), () => ({ fen, orient: F.side, lines: [{ label: 'Son coup', sans: sanTokens(F.played.refut) }] }), () => board.set(game, F.side, last));

  function load() {
    if (S.i >= S.ids.length) return finish();
    F = byId.get(S.ids[S.i])!; const a = afterFault(F), san = quietReply(F); if (!a || !san) { S.i++; return load(); }
    fen = a.fen; mine = last = a.move; want = san; const c = new Chess(fen), m = tryMove(c, san); if (!m) { S.i++; return load(); } wantUci = uciOf(m);
    tries = hints = 0; XS.available(false, 'Trouve son coup, ou affiche la solution, pour explorer la position.');
    header(`Contre ${F.opp}`, `${S.i + 1} sur ${S.ids.length}`);
    // ta gaffe se joue sous tes yeux, puis c'est à lui
    over = true; game = new Chess(F.fen); board.set(game, F.side); clearTimeout(wait);
    wait = window.setTimeout(() => { game = new Chess(fen); board.set(game, F.side, last, true); over = false; }, 450);
    say('idle', `<p class="lead"><i class="stm ${him()}"></i>À lui de jouer</p><p class="why">Tu viens de jouer ${esc(num(F.played.san, false))}. Trouve son coup : ni échec, ni prise.</p>`);
    actions.className = 'actions duo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bSol">Solution</button>`;
    $('#bHint', actions).onclick = () => { if (over) return; hints++; board.hint(hints > 1 ? [wantUci.slice(0, 2), wantUci.slice(2, 4)] : [wantUci.slice(0, 2)]); };
    $('#bSol', actions).onclick = () => { if (!over) reveal(false); };
  }
  function attempt(m: Move) {
    tries++; if (uciOf(m) === wantUci) return reveal(true);
    board.set(game, F.side, last); board.flash(m.to, 'bad');
    say('oops', `<p class="lead bad">${esc(m.san)} ${m.captured ? 'est une prise' : m.san.includes('+') ? 'est un échec' : 'ne suffit pas'}</p><p>${m.captured || m.san.includes('+') ? 'Cherche un coup calme, qui crée une menace.' : 'Que pourrait-il attaquer, ou préparer, en un coup ?'}</p>`);
  }
  function reveal(found: boolean) {
    over = true; const clean = found && tries === 1 && !hints, t = Date.now(), key = calmKey(F.id); last = tryMove(game, want); board.set(game, F.side, last, true); if (last) board.flash(last.to, 'good');
    store.state.fault[key] = schedulePos(store.state.fault[key], !found ? 'fail' : clean ? 'good' : 'ok', Math.max(1, tries)); if (clean) S.clean++;
    void logEvents([{ id: evId(t), t, k: fenKey(fen), uci: wantUci, r: !found ? 0 : clean ? 2 : 1, src: 'faute', ref: key }]); markActive(); save(); S.i++;
    const g = store.games.find(x => x.id === F.game), real = g?.sans[F.ply + 1];
    say(found ? 'happy' : 'talk', `<p class="lead">${found ? `<span class="okb">${icon('check')}</span>` : 'Son coup : '}${esc(num(want, true))}${clean ? '<span class="tag ok">du premier coup</span>' : ''}</p><p class="punch">${esc(calmWhy(F))}</p>
      <p>Il fallait jouer ${esc(num(F.best.san, false))}.${real ? (real.replace(/[+#]/g, '') === want ? ' Dans la partie, il l\'a trouvé.' : ' Dans la partie, il ne l\'a pas vu.') : ''}</p>
      <div class="ingame"><p class="odds"><span>Tes chances</span><b>${Math.round(F.played.wp_before)} %</b>${icon('arrow')}<b class="down">${Math.round(F.played.wp_after)} %</b></p></div>`);
    actions.className = 'actions duo'; actions.innerHTML = `<button class="btn pri" id="bNext">${S.i < S.ids.length ? 'Suivante' : 'Terminer'}</button>${g ? `<a class="btn" href="${gameUrl(F.game, F.ply + 1, `#/calme?r=${encodeURIComponent(back)}`)}">Voir la partie</a>` : ''}`;
    $('#bNext', actions).onclick = load; XS.available(true);
  }
  function finish() {
    const n = S.ids.length, left = calmLeft(store.faults, store.state.fault); cur = null; SFX.done(); syncSoon(); header('', ''); XS.destroy();
    root.innerHTML = `<div class="endwrap"><section class="endcard"><h1>${S.clean} sur ${n} du premier coup</h1><p>${left ? `Encore ${plural(left, 'position')} de tes parties que tu n'as pas vue${left > 1 ? 's' : ''}.` : 'Tu les as toutes vues. Celles que tu as ratées reviendront.'}</p>
      <div class="row"><button class="btn pri" id="bAgain">${left >= SET ? `Encore ${SET}` : 'Continuer'}</button><a class="btn" href="${back}">Terminer</a></div></section></div>`;
    $('#bAgain', root).onclick = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
  load();
  return () => { clearTimeout(wait); XS.destroy(); board.destroy(); syncSoon(); };
}
