/**
 * Les ouvertures à l'écran. Un modèle simple, celui de Chessreps :
 * une ouverture = une liste de lignes ; un chiffre = lignes apprises sur le total ;
 * deux gestes = « Apprendre » (la ligne suivante) et « Réviser » (les lignes à revoir).
 * Une ligne se joue toujours en entier, depuis le coup 1.
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { cardById, courseLines, linesToReview, nextToLearn, openingLines, pathTo, playable, reviewCard, shouldReschedule, stateById, statusOfLine, trunkOf, trunkOk, type OpeningLine, type TrunkCard, type Via } from '../core/trunk';
import type { PosState, System } from '../core/types';
import { Board, miniFen } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { coachSay, type Mood } from '../ui/coach';
import { lineTitle } from '../core/names';
import { SFX } from '../ui/sound';
import { BR, REP, markActive, save, store } from './store';
import { syncSoon } from './api';

const st = (id: string): PosState | undefined => stateById(id, store.state.trunk, store.state.br);
const pctOf = (p: number) => { const v = p * 100; return (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toString().replace('.', ',') + ' %'; };
/** « 3.Bc4 » ou « 3…e6 » : le coup joué au demi-coup `ply` (compté depuis zéro). */
const numbered = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '…'}${san}`;
const getLS = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const setLS = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* stockage bloqué */ } };
/** La dernière ouverture travaillée : c'est elle que « Apprendre » reprend depuis l'onglet et depuis l'accueil. */
const LAST = 'cd_open_last';
export const getLastOpening = () => getLS(LAST);

/* ---------- les ouvertures et leurs lignes ---------- */

interface Family { name: string; ids: string[] }
/** Les ouvertures (familles de cours) : fournies par l'onglet Ouvertures, qui sait les regrouper. */
let families: () => Family[] = () => [];
export const registerFamilies = (f: typeof families) => { families = f; };
const SYS_NAME = new Map(REP.blocs.flatMap(b => b.systemes.map(s => [s.id, s.titre] as const)));
const famOf = (sysId: string): Family => families().find(f => f.ids.includes(sysId)) ?? { name: SYS_NAME.get(sysId) ?? '', ids: [sysId] };
/** Où tu en es dans une ouverture : ses lignes, combien sont apprises, lesquelles sont à revoir, laquelle vient ensuite. */
function progress(ids: string[]) {
  const lines = openingLines(ids), done = lines.filter(l => statusOfLine(l.ids, st) !== 'new').length;
  return { lines, total: lines.length, done, review: linesToReview(lines, st), next: nextToLearn(lines, st) };
}
/** L'ouverture que « Apprendre » reprend : la dernière travaillée s'il lui reste une ligne, sinon la plus jouée qui en a une. */
function currentOpening(): Family | null {
  const fams = families().filter(f => nextToLearn(openingLines(f.ids), st)), last = getLS(LAST);
  const weight = (f: Family) => f.ids.reduce((a, id) => a + trunkOf(id).reduce((x, c) => x + c.p, 0), 0);
  return fams.find(f => f.ids.includes(last)) ?? fams.sort((a, b) => weight(b) - weight(a))[0] ?? null;
}
/** Toutes les lignes à revoir, toutes ouvertures confondues. */
const allReview = () => families().flatMap(f => linesToReview(openingLines(f.ids), st));

/* ---------- ce que l'onglet Ouvertures et l'accueil en montrent ---------- */

/** La tuile de tête : un seul chiffre. */
export function trunkTiles(): string {
  let done = 0, total = 0; for (const f of families()) { const p = progress(f.ids); done += p.done; total += p.total; }
  if (!total) return '';
  return `<div class="tiles ttiles"><div class="surf tile padded"><h2>Lignes apprises</h2><span class="tn">${done} sur ${total}</span><span class="obar" aria-hidden="true"><i style="--w:${Math.round(100 * done / total)}%"></i></span></div></div>`;
}
/** Le socle : « Réviser » s'il y a des lignes à revoir, et « Apprendre », qui dit dans quelle ouverture et quelle ligne. */
function dock(learn: { sys: string; name?: string; rank: number; total: number } | null, review: number, reviewHref: string, play?: string): string {
  const go = learn ? `<a class="btn pri cgo" href="#/seance?a=${learn.sys}"><b>Apprendre</b><small>${learn.name ? `${esc(learn.name)} · ` : ''}ligne ${learn.rank} sur ${learn.total}</small></a>`
    : review ? `<a class="btn pri cgo" href="${reviewHref}"><b>Réviser</b><small>${plural(review, 'ligne')} à revoir</small></a>`
    : '<span class="btn pri cgo calm"><b>Tout est appris</b><small>Rejoue une ligne quand tu veux</small></span>';
  const rv = learn && review ? `<a class="btn cside" href="${reviewHref}">${icon('restart')}Réviser<i class="ccnt">${review}</i></a>` : '';
  return `<div class="cdock">${play ? `<a class="btn cside" href="${play}">${icon('rook')}Jouer</a>` : ''}${rv}${go}</div>`;
}
const learnOf = (f: Family | null) => { if (!f) return null; const p = progress(f.ids); return p.next ? { sys: f.ids[0], name: f.name, rank: p.lines.indexOf(p.next) + 1, total: p.total } : null; };
export function trunkDock(): string { return dock(learnOf(currentOpening()), allReview().length, '#/seance?rv=all'); }
/** Sous le nom d'une ouverture, dans la liste : « 4 sur 21 lignes ». `null` : elle n'a pas de ligne. */
export function trunkRow(sysIds: string[]): { text: string; w: number; next: boolean } | null {
  const p = progress(sysIds); if (!p.total) return null;
  return { text: `${p.done} sur ${plural(p.total, 'ligne')}`, w: Math.round(100 * p.done / p.total), next: !!p.next };
}
/** Pour l'accueil : la ligne à apprendre (la même que le bouton de l'onglet), et le nombre de lignes à revoir. */
export function openingPlan(): { learn: { sys: string; name: string; sub: string; thumb: string } | null; review: number } {
  const f = currentOpening(), l = learnOf(f), nx = f ? progress(f.ids).next : undefined, c = nx?.end;
  return { learn: l && f ? { sys: l.sys, name: f.name, sub: `Ligne ${l.rank} sur ${l.total}`, thumb: c ? miniFen(c.fen, c.side) : '' } : null, review: allReview().length };
}

/* ---------- la page d'une ouverture : une seule liste de lignes ---------- */

const PILL = { new: ['À apprendre', 'new'], done: ['Apprise', 'ok'], due: ['À revoir', 'due'] } as const;
/** Des coups à la suite, numérotés comme sur une feuille de partie : « 4.Bg5 dxc4 5.e4 ». */
function sanSeq(items: { ply: number; san: string }[], max = 6): string {
  const out = items.slice(0, max).map((m, i) => (m.ply % 2 === 0 ? `${m.ply / 2 + 1}.${m.san}` : i === 0 ? `${(m.ply + 1) / 2}…${m.san}` : m.san));
  return out.join(' ') + (items.length > max ? ' …' : '');
}
/** Le titre et la ligne de détail d'une ligne de la liste. Fréquente : ses coups, sa part de tes parties. Plus loin : son nom, ses coups. */
function lineLabel(l: OpeningLine, ids: string[]): { title: string; sub: string } {
  if (!l.line) { const path = l.end ? pathTo(l.end) : [], from = l.from ?? 0;
    const moves = path.slice(from).flatMap(c => [...(c.via ? [{ ply: c.ply - 1, san: c.via.san }] : []), { ply: c.ply, san: c.san }]);
    return { title: sanSeq(moves), sub: `${pctOf((path.slice(from).find(c => ids.includes(c.sys)) ?? path[from]).p)} de tes parties` }; }
  const b = BR[l.line], side = b.bloc.side, ply = (side === 'w' ? 2 * (l.d ?? 0) : 2 * (l.d ?? 0) + 1), start = Math.max(0, ply - 1);
  return { title: lineTitle(b.br.titre), sub: sanSeq(b.br.moves.slice(start).map((m, i) => ({ ply: start + i, san: m.san })), 4) };
}
/**
 * La page d'une ouverture : ce que tu en sais (un chiffre), puis toutes ses lignes dans l'ordre où on les apprend.
 * On touche une ligne pour la jouer. En bas : « Apprendre » la suivante, « Réviser » celles à revoir, « Jouer » une partie.
 */
export function viewOpening(root: HTMLElement, systems: System[]) {
  const ids = systems.map(s => s.id), p = progress(ids), here = encodeURIComponent(`#/o/${ids[0]}`);
  const rows = p.lines.map(l => { const { title, sub } = lineLabel(l, ids), [label, cls] = PILL[statusOfLine(l.ids, st)], e = l.end;
    return `<a class="orow trow" href="#/seance?${l.line ? `l=${l.line}` : `c=${e!.id}`}&r=${here}">${e ? miniFen(e.fen, e.side).replace('class="mini"', 'class="mini cthumb"') : ''}
      <span class="ot"><b>${esc(title)}</b><small>${esc(sub)}</small></span><span class="tstat ${cls}">${label}</span></a>`; });
  const learn = p.next ? { sys: ids[0], rank: p.lines.indexOf(p.next) + 1, total: p.total } : null;
  root.innerHTML = `<div class="tlist ol">
    ${p.total ? `<div class="tiles ttiles"><div class="surf tile padded"><h2>Lignes apprises</h2><span class="tn">${p.done} sur ${p.total}</span><span class="obar" aria-hidden="true"><i style="--w:${Math.round(100 * p.done / p.total)}%"></i></span></div></div>
      <div class="surf ocard">${rows.join('')}</div>` : '<p class="onote">Cette ouverture n\'a pas encore de ligne.</p>'}</div>
    ${dock(learn, p.review.length, `#/seance?rv=${ids[0]}`, `#/arena/${ids[0]}`)}`;
}

/* ---------- jouer des lignes ---------- */

/** Le coup adverse, dit par le coach : sa fréquence quand on la connaît, et son écart avec le meilleur coup quand il y en a un. */
function viaText(num: string, v: Via | undefined): string {
  if (!v || !v.f) return `Il joue ${num}.`;
  if (v.q === 'weak' && v.top) return `Il joue ${num} : le plus joué à ton niveau (${v.f} %), mais pas le meilleur coup.`;
  if (v.q === 'weak') return `Il joue ${num} (${v.f} % des parties) : un coup moins bon, à toi d'en profiter.`;
  if (v.q === 'best') return `Il joue ${num} : moins joué (${v.f} %), mais c'est le meilleur coup.`;
  return `Il joue ${num}, comme dans ${v.f} % des parties.`;
}
/** Une ligne à jouer : ses positions, les coups adverses, l'ouverture où elle est rangée et son rang dans la liste. */
interface Run { path: TrunkCard[]; opp: (Via | undefined)[]; fam: Family; rank: number; total: number; fresh: boolean }
function runOf(l: OpeningLine, fam: Family): Run | null {
  const p = playable(l), lines = openingLines(fam.ids); if (!p) return null;
  return { ...p, fam, rank: lines.indexOf(l) + 1, total: lines.length, fresh: statusOfLine(l.ids, st) === 'new' };
}
export interface SessionScope { learn?: string; review?: string; only?: string; line?: string; back?: string }
/**
 * Jouer des lignes. `learn` : la ligne suivante d'une ouverture (puis la suivante, tant que tu continues) ;
 * `review` : les lignes à revoir d'une ouverture, ou de toutes (`all`) ; `only` ou `line` : une ligne choisie dans la liste.
 * Chaque ligne se joue depuis le coup 1 ; `header` met à jour le titre et le sous-titre de la page.
 */
export function mountTrunkSession(root: HTMLElement, header: (title: string, sub: string) => void, scope: SessionScope = {}): () => void {
  const mode: 'learn' | 'review' | 'play' = scope.review ? 'review' : scope.only || scope.line ? 'play' : 'learn';
  /** L'ouverture où l'on est (pour enchaîner sur « Ligne suivante »), et les lignes à jouer maintenant. */
  let fam: Family | null = null, runs: Run[] = [];
  if (mode === 'review') {
    const fams = scope.review === 'all' ? families() : [famOf(scope.review!)];
    runs = fams.flatMap(f => linesToReview(openingLines(f.ids), st).map(l => runOf(l, f))).filter((r): r is Run => !!r).slice(0, 12);
  } else if (mode === 'play') {
    const card = scope.only ? cardById(scope.only) : undefined, sys = card?.sys ?? (scope.line ? BR[scope.line]?.sys.id : undefined);
    if (sys) { fam = famOf(sys); const lines = openingLines(fam.ids), l = lines.find(x => x.key === (card ? `c:${card.id}` : `l:${scope.line}`));
      let r = l ? runOf(l, fam) : null;
      // pas dans la liste (une position au milieu d'une ligne, une ligne du cours rangée sous une autre) : on la joue quand même
      if (!r && card) { const path = pathTo(card); r = { path, opp: path.map(c => c.via), fam, rank: 0, total: lines.length, fresh: false }; }
      if (!r && scope.line) { const cl = courseLines(sys).find(x => x.id === scope.line); if (cl) r = { path: cl.path, opp: cl.opp, fam, rank: 0, total: lines.length, fresh: false }; }
      if (r) runs = [r]; }
  } else { fam = scope.learn ? famOf(scope.learn) : currentOpening(); const nx = fam ? nextToLearn(openingLines(fam.ids), st) : undefined, r = nx && fam ? runOf(nx, fam) : null; if (r) runs = [r]; }
  if (fam) setLS(LAST, fam.ids[0]);
  const back = scope.back ?? (fam ? `#/o/${fam.ids[0]}` : '#/rep');
  root.innerHTML = `<div class="trainer cours tsess"><div class="tboard"><div id="board"></div><div class="stepper" id="stepper"></div></div>
    <div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div id="tx"></div><div class="actions" id="actions"></div></div></div></div>`;
  // sur téléphone, le coach parle au-dessus du plateau, comme dans les cours
  { const t = $('.tsess', root), c = $('#coach', root); if (matchMedia('(max-width:899px)').matches) { c.classList.add('ctop'); t.insertBefore(c, t.firstChild); } }
  const coach = $('#coach', root), actions = $('#actions', root), tx = $('#tx', root), stepper = $('#stepper', root), sess = $('.tsess', root);
  const res = new Map<string, boolean>();   // sur toute la séance : le premier essai de chaque position, pour le bilan
  let si = 0, R: Run, ki = 0, C: TrunkCard, game = new Chess(), last: Move | null = null, marks: boolean[] = [], faults = 0;
  let phase: 'auto' | 'ask' | 'done' = 'auto', tries = 0, hinted = 0, edge: Via | undefined, alive = true, swap = false, praise: { num: string; idea: string } | null = null;
  const timers = new Set<number>(), wait = (ms: number) => new Promise<void>(r => { const t = window.setTimeout(() => { timers.delete(t); r(); }, ms); timers.add(t); });
  const board = new Board($('#board', root), { movable: () => (phase === 'ask' ? C.side : null), onMove: m => attempt(m) });
  const MOOD: Record<string, Mood> = { you: 'talk', ok: 'happy', bad: 'oops', '': 'idle' };
  const say = (cls: string, lead: string, why: string) => { coach.innerHTML = coachSay(MOOD[cls] ?? 'idle', `<p class="lead ${cls}">${lead}</p>${why ? `<p class="why">${why}</p>` : ''}`); };
  /** Un trait par coup de la ligne : fait (juste ou raté), en cours, à venir. */
  const steps = () => { stepper.innerHTML = R.path.map((_, k) => `<i class="${k < marks.length ? (marks[k] ? 'ok' : 'bad') : k === ki ? 'cur' : ''}"></i>`).join(''); };
  /** Le numéro du dernier coup joué sur le plateau, façon « 3.Bc4 » ou « 3…e6 ». */
  const lastNum = () => (last ? numbered(game.history().length - 1, last.san) : '');
  const seeLine = (line: string) => `<a class="btn" href="#/l/${line}/explore?r=${encodeURIComponent(location.hash)}">Voir la ligne</a>`;

  function startRun() {
    if (si >= runs.length) return finish();
    R = runs[si]; ki = 0; marks = []; faults = 0; game = new Chess(); last = null; edge = undefined; praise = null; swap = false; tx.innerHTML = '';
    header(mode === 'review' ? `Révision ${si + 1} sur ${runs.length}` : R.rank ? `Ligne ${R.rank} sur ${R.total}` : 'Une ligne', R.fam.name);
    board.set(game, R.path[0].side, null); actions.className = 'actions'; actions.innerHTML = ''; steps();
    void advance();
  }
  /** Le coup adverse (s'il y en a un), puis à toi. */
  async function advance(): Promise<void> {
    if (!alive) return;
    if (ki >= R.path.length) return endRun();
    C = R.path[ki]; edge = R.opp[ki];
    if (edge) { await wait(320); if (!alive) return; last = tryMove(game, uciToObj(edge.uci)); board.set(game, C.side, last, true);
      // un coup adverse moins bon porte sa marque sur sa case, comme dans les cours
      if (last && edge.q === 'weak') board.mark({ sq: last.to, text: '?', cls: 'mistake', label: 'Coup moins bon de ton adversaire' }); }
    // garde-fou : la position du plateau doit être celle de la fiche
    if (game.fen().split(' ').slice(0, 4).join(' ') !== C.fen.split(' ').slice(0, 4).join(' ')) { game = new Chess(C.fen); last = null; board.set(game, C.side, null); }
    phase = 'ask'; tries = 0; hinted = 0; tx.innerHTML = ''; sess.dataset.card = C.id; steps();
    const via = last ? esc(viaText(lastNum(), edge)) : 'Ton premier coup.';
    // après un coup nouveau trouvé seul : le coach dit en une phrase ce qu'il faisait, pendant que tu cherches le suivant
    if (praise) say('ok', `Bien, ${esc(praise.num)} !`, `${esc(praise.idea)}</p><p class="why">${via}`); else say('you', `<i class="stm ${C.side}"></i>À toi`, via);
    praise = null; actions.className = 'actions'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button>`;
  }
  /** Le verdict. Un bon coup n'arrête rien ; une faute montre la réponse et son idée, puis « Continuer ». */
  function settle(ok: boolean, played: Move | null) {
    phase = 'done'; marks[ki] = ok; if (!ok) faults++;
    const s0 = st(C.id), wasNew = !s0 || !s0.reps;
    if (!res.has(C.id)) { res.set(C.id, ok); if (shouldReschedule(s0, ok)) { (store.state.trunk ??= {})[C.id] = reviewCard(s0, ok); save(); syncSoon(); } }
    steps();
    // un autre coup qui se vaut : on le dit, puis le plateau reprend le coup du cours pour que la suite soit la bonne
    swap = ok && !!played && uciOf(played) !== C.uci;
    if (ok && !swap) { actions.innerHTML = ''; praise = wasNew && C.idea ? { num: lastNum(), idea: C.idea } : null; return next(); }
    if (swap) say('ok', 'Ça se joue aussi', `Le cours joue ${esc(numbered(game.history().length - 1, C.san))}. ${esc(C.idea)}`);
    else say('', `La réponse : ${esc(lastNum())}`, esc(C.idea));
    actions.className = 'actions tduo'; actions.innerHTML = `${seeLine(C.line)}<button class="btn pri" id="bNext">Continuer</button>`;
  }
  function attempt(m: Move) {
    if (phase !== 'ask') return;
    if (trunkOk(C, uciOf(m))) { last = tryMove(game, m); board.set(game, C.side, last, true); board.flash(m.to, 'good'); settle(tries === 0 && hinted < 2, m); return; }
    tries++; board.set(game, C.side, last); board.flash(m.to, 'bad');
    if (tries >= 2) return reveal();
    const why = BR[C.line]?.br.wrong?.[C.k]?.[uciOf(m)];   // une faute que tout le monde fait ici : le coach dit pourquoi
    say('bad', why ? 'Erreur classique' : 'Pas ce coup-là', why ? esc(why) : 'Essaie encore une fois.');
    actions.className = 'actions tduo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bShow">Réponse</button>`;
  }
  /** Montre le coup du cours et le joue sur le plateau. */
  function reveal() { tries = Math.max(tries, 1); last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true); SFX.bad?.(); settle(false, null); }
  function hint() { hinted++; const u = C.uci; board.hint(hinted >= 2 ? [u.slice(0, 2), u.slice(2, 4)] : [u.slice(0, 2)]); }
  function next() {
    if (phase !== 'done') return; phase = 'auto';   // un double appui sur « Continuer » ne saute pas une position
    if (swap) { swap = false; game.undo(); last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true); }
    ki++; void advance();
  }
  /** La fin d'une ligne : sans faute elle est apprise, sinon on propose de la refaire. Ce que les adversaires jouent ensuite s'affiche en flèches. */
  function endRun() {
    phase = 'done'; markActive(); steps();
    const end = R.path[R.path.length - 1], reps = end.reps, n = game.history().length;
    if (reps.length) board.overlay({ arrows: reps.map(r => ({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), cls: 'plan' })), badges: reps.map(r => ({ sq: r.uci.slice(2, 4), text: `${r.p} %`, cls: 'freq', label: `${r.san}, ${r.p} % des parties` })) });
    const said = [praise ? esc(praise.idea) : '', reps.length ? `Ensuite, le plus joué est ${esc(numbered(n, reps[0].san))}.` : ''].filter(Boolean); praise = null;
    say(faults ? '' : 'ok', faults ? plural(faults, 'faute') : mode === 'review' ? 'Sans faute' : R.fresh ? 'Ligne apprise' : 'Sans faute', said.join('</p><p class="why">'));
    if (!faults) SFX.done();
    // la suite : en révision, la ligne suivante de la file ; sinon la prochaine ligne à apprendre de cette ouverture
    const nx = mode === 'review' ? si < runs.length - 1 : !!nextToLearn(openingLines(R.fam.ids), st);
    const go = `<button class="btn${faults ? '' : ' pri'}" id="bSeg">${nx ? 'Ligne suivante' : 'Terminer'}</button>`;
    actions.className = 'actions tduo'; actions.innerHTML = faults ? `${go}<button class="btn pri" id="bRedo">Refaire la ligne</button>` : `${seeLine(end.line)}${go}`;
  }
  /** Après une ligne : la suivante de la file (révision), ou la prochaine à apprendre de la même ouverture ; sinon on sort. */
  function goNext() {
    if (mode === 'review') { si++; return startRun(); }
    const nx = nextToLearn(openingLines(R.fam.ids), st), r = nx ? runOf(nx, R.fam) : null;
    if (!r) { location.hash = back; return; }
    runs = [r]; si = 0; startRun();
  }
  /** L'écran de fin : pour une révision terminée, ou quand il n'y avait rien à faire. */
  function finish() {
    phase = 'done'; const total = res.size, good = [...res.values()].filter(Boolean).length, left = mode !== 'review' ? 0 : scope.review === 'all' ? allReview().length : linesToReview(openingLines(famOf(scope.review!).ids), st).length;
    let done = 0, all = 0; for (const f of families()) { const p = progress(f.ids); done += p.done; all += p.total; }
    header(total ? 'Révision terminée' : mode === 'review' ? 'Rien à réviser' : 'Tout est appris', total ? plural(runs.length, 'ligne') : '');
    root.innerHTML = `<div class="tend"><div class="tiles">
      ${total ? `<div class="surf tile padded thero"><h2>Coups trouvés du premier coup</h2><span class="tn">${good} sur ${total}</span></div>` : ''}
      <div class="surf tile t2 padded"><h2>Lignes apprises</h2><span class="tn">${done}</span><small>sur ${all}</small></div>
      <div class="surf tile t2 padded"><h2>À revoir</h2><span class="tn">${left}</span><small>${left > 1 ? 'lignes' : 'ligne'}</small></div>
    </div></div><div class="tendact">${left ? `<a class="btn" href="${back}">Terminer</a><a class="btn pri" data-again href="${location.hash}">Continuer</a>` : `<a class="btn pri" href="${back}">Terminer</a>`}</div>`;
  }
  const onClick = (e: Event) => {
    // « Continuer » la révision : la même adresse, donc on relance la page à la main
    if ((e.target as HTMLElement).closest('a[data-again]')) { e.preventDefault(); window.dispatchEvent(new HashChangeEvent('hashchange')); return; }
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    if (b.id === 'bHint') hint(); else if (b.id === 'bShow') reveal(); else if (b.id === 'bNext') next();
    else if (b.id === 'bSeg' && phase === 'done') { phase = 'auto'; goNext(); } else if (b.id === 'bRedo' && phase === 'done') { phase = 'auto'; startRun(); } };
  root.addEventListener('click', onClick);
  const onKey = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === 'ArrowRight') && phase === 'done') { const b = root.querySelector<HTMLButtonElement>('#bNext,#bRedo,#bSeg.pri'); if (b) { e.preventDefault(); b.click(); } } };
  window.addEventListener('keydown', onKey);
  startRun();
  return () => { alive = false; for (const t of timers) clearTimeout(t); root.removeEventListener('click', onClick); window.removeEventListener('keydown', onKey); };
}
