/**
 * Le tronc à l'écran : la séance du jour (une position, un coup), la liste des positions d'une ouverture,
 * et ce que l'onglet Ouvertures en montre. Une seule porte d'entrée : le bouton « Séance du jour ».
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { SESSION_SIZE, cardById, cardKnown, cardState, cardStatus, drawReply, edgesOf, freeTargets, learnLines, linesOf, pathTo, reviewCard, reviewTargets, shouldReschedule, tree, trunk, trunkCount, trunkOf, trunkOk, type TrunkCard } from '../core/trunk';
import type { PosState, System } from '../core/types';
import { Board, miniFen } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { coachSay, type Mood } from '../ui/coach';
import { SFX } from '../ui/sound';
import { BR, REP, markActive, save, store } from './store';
import { syncSoon } from './api';

const stateOf = (c: TrunkCard): PosState | undefined => cardState(c, store.state.trunk, store.state.br);
const pctOf = (p: number) => { const v = p * 100; return (v >= 10 ? Math.round(v) : v >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 10) / 10).toString().replace('.', ',') + ' %'; };
/** « 3.Bc4 » ou « 3…e6 » : le coup joué au demi-coup `ply` (compté depuis zéro). */
const numbered = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '…'}${san}`;

/** Où tu en es, pour tout le tronc ou pour un ensemble de cours. */
export function trunkNow(sysIds?: string[]) {
  const cards = sysIds ? sysIds.flatMap(id => trunkOf(id)) : trunk();
  return { cards, ...trunkCount(cards, stateOf) };
}

/* ---------- l'onglet Ouvertures ---------- */
/** En haut de la liste : ton tronc, en un chiffre et une barre. */
export function trunkTiles(): string {
  const n = trunkNow(), w = n.total ? Math.round(100 * n.known / n.total) : 0;
  return `<div class="tiles ttiles"><div class="surf tile padded"><h2>Ton tronc</h2><span class="tn">${n.known}</span><small>sur ${plural(n.total, 'position')} que tu rencontres vraiment</small>
    <span class="obar" aria-hidden="true"><i style="--w:${w}%"></i></span></div></div>`;
}
/** Le socle de la liste : un seul bouton, qui dit ce que la séance contient. */
export function trunkDock(): string {
  const q = planCount(), parts = planParts(q);
  const short = [q.games ? plural(q.games, 'partie') : '', q.lines ? plural(q.lines, 'ligne') : ''].filter(Boolean).join(', ');
  const label = parts.length ? `<b>Continuer</b><small>${esc(q.name)} · ${short}</small>` : '<b>Ouvertures à jour</b><small>Rien à revoir : une partie pour le plaisir ?</small>';
  return `<div class="cdock"><a class="btn pri cgo${parts.length ? '' : ' calm'}" href="#/seance">${label}</a></div>`;
}
/** Sous le nom d'une ouverture, dans la liste : « 21 sur 24 positions », et la barre qui va avec. */
export function trunkRow(sysIds: string[]): { text: string; w: number } | null {
  const n = trunkNow(sysIds); if (!n.total) return null;
  return { text: `${n.known} sur ${plural(n.total, 'position')}`, w: Math.round(100 * n.known / n.total) };
}

/* ---------- les positions d'une ouverture ---------- */
const STATUS = { new: ['Nouvelle', 'new'], known: ['Sue', 'ok'], due: ['À revoir', 'due'] } as const;
/** La liste des positions du tronc d'une ouverture : pour regarder où tu en es. On en touche une pour la jouer. */
export function viewTrunkList(root: HTMLElement, systems: System[]) {
  const cards = systems.flatMap(s => trunkOf(s.id)).sort((a, b) => b.p - a.p), n = trunkCount(cards, stateOf);
  const row = (c: TrunkCard) => { const s = stateOf(c), [label, cls] = STATUS[cardStatus(s)];
    const before = c.ply ? numbered(c.ply - 1, BR[c.line].br.moves[c.k - 1]?.san ?? '') : 'Premier coup';
    return `<a class="orow trow" href="#/seance?c=${c.id}">${miniFen(c.fen, c.side).replace('class="mini"', 'class="mini cthumb"')}
      <span class="ot"><b>${c.ply ? 'Après ' : ''}${esc(before)}</b><small>Tu joues ${esc(numbered(c.ply, c.san))} · ${pctOf(c.p)} des parties</small></span><span class="tstat ${cls}">${label}</span></a>`; };
  root.innerHTML = `<div class="tlist">
    <div class="tiles ttiles"><div class="surf tile padded"><h2>Positions sues</h2><span class="tn">${n.known} sur ${n.total}</span><span class="obar" aria-hidden="true"><i style="--w:${n.total ? Math.round(100 * n.known / n.total) : 0}%"></i></span></div></div>
    ${cards.length ? `<div class="surf ocard">${cards.map(row).join('')}</div>` : '<p class="onote">Aucune position de cette ouverture n\'est assez fréquente pour faire partie du tronc.</p>'}
</div>
    ${cards.length ? `<div class="cdock"><a class="btn pri cgo" href="#/seance?o=${systems[0].id}"><b>Séance sur cette ouverture</b><small>${n.fresh ? 'Ses lignes, depuis le coup 1' : 'Tout est vu : en parties, comme en vrai'}</small></a></div>` : ''}`;
}

/* ---------- la séance ---------- */
/**
 * Un morceau de séance. `line` : une ligne à apprendre depuis le coup 1 (ce que tu as déjà tapé dans la séance se rejoue
 * tout seul). `game` : une partie de révision, où tu tapes tout et où l'adversaire tire la suite au sort après `path`.
 * `redo` : on rejoue le chemin tout seul et on ne te redemande que les positions ratées (`ask`).
 */
interface Seg { kind: 'line' | 'game' | 'redo'; path: TrunkCard[]; ask?: Set<string> }
const inScope = (sys?: string[]) => (c: TrunkCard) => !sys || sys.includes(c.sys);
/** Ce que contient une séance : d'abord les parties de révision, puis les lignes nouvelles. Rien à faire : quelques parties libres. */
function planSession(sys?: string[], free = true): Seg[] {
  const cards = tree().filter(inScope(sys));
  const games: Seg[] = reviewTargets(cards, stateOf).map(t => ({ kind: 'game', path: pathTo(t) }));
  const lines: Seg[] = learnLines(linesOf(sys), stateOf, SESSION_SIZE).map(path => ({ kind: 'line', path }));
  if (games.length || lines.length || !free) return [...games, ...lines];
  return freeTargets(cards, stateOf).map(t => ({ kind: 'game', path: pathTo(t) }));
}
/** Les ouvertures (familles de cours) : fournies par l'onglet Ouvertures, qui sait les regrouper. */
let families: () => { name: string; ids: string[] }[] = () => [];
export const registerFamilies = (f: typeof families) => { families = f; };
/**
 * L'ouverture du jour : celle qui en a le plus besoin, en parts de parties (positions à revoir, plus positions jamais vues).
 * Une séance reste dans une seule ouverture : on y révise, puis on y apprend la suite.
 */
function todayOpening(now = Date.now()): { name: string; ids: string[] } | null {
  let best: { name: string; ids: string[] } | null = null, top = 0;
  for (const f of families()) { let need = 0;
    for (const c of tree()) { if (!f.ids.includes(c.sys)) continue; const st = stateOf(c); if (!st || !st.reps) need += c.p; else if ((st.due ?? 0) <= now) need += c.p * (1 + (st.lapses || 0)); }
    if (need > top) { top = need; best = f; } }
  return best;
}
/** Depuis une position de la liste : les lignes qui passent par elle, celles qui ont du nouveau d'abord. */
function planFrom(card: TrunkCard): Seg[] {
  const through = linesOf().filter(l => l.includes(card)); let lines = learnLines(through, stateOf, SESSION_SIZE);
  if (!lines.length) lines = through.sort((a, b) => b[b.length - 1].p - a[a.length - 1].p).slice(0, 3);
  return lines.map(path => ({ kind: 'line', path }));
}
const SYS_NAME = new Map(REP.blocs.flatMap(b => b.systemes.map(s => [s.id, s.titre] as const)));
/** Le coup adverse, dit par le coach : sa fréquence, et son écart avec le meilleur coup quand il y en a un. */
function viaText(num: string, v: { f: number; q?: 'weak' | 'best'; top?: 1 } | undefined): string {
  if (!v) return `Il joue ${num}.`;
  if (v.q === 'weak' && v.top) return `Il joue ${num} : le plus joué à ton niveau (${v.f} %), mais pas le meilleur coup.`;
  if (v.q === 'weak') return `Il joue ${num} (${v.f} % des parties) : un coup moins bon, à toi d'en profiter.`;
  if (v.q === 'best') return `Il joue ${num} : moins joué (${v.f} %), mais c'est le meilleur coup.`;
  return `Il joue ${num}, comme dans ${v.f} % des parties.`;
}
/**
 * Une séance : des lignes et des parties jouées depuis le coup 1. `scope.only` : une seule position, ouverte depuis la
 * liste ; `scope.sys` : une ouverture ou un groupe. `header` met à jour le titre et le sous-titre de la page.
 */
export function mountTrunkSession(root: HTMLElement, header: (title: string, sub: string) => void, scope: { only?: string; sys?: string[]; back?: string } = {}): () => void {
  const { only, sys: sysIds } = scope, one = only ? cardById(only) : undefined;
  if (only && !one) { location.replace('#/rep'); return () => { /* rien à nettoyer */ }; }
  // sans ouverture choisie : celle du jour
  const segs: Seg[] = one ? planFrom(one) : planSession(sysIds ?? todayOpening()?.ids);
  const back = scope.back ?? (one ? `#/t/${one.sys}` : '#/rep');
  const hright = document.getElementById('hright');
  root.innerHTML = `<div class="trainer cours tsess"><div class="tboard"><div id="board"></div><div class="stepper" id="stepper"></div></div>
    <div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div id="tx"></div><div class="actions" id="actions"></div></div></div></div>`;
  // sur téléphone, le coach parle au-dessus du plateau, comme dans les cours
  { const t = $('.tsess', root), c = $('#coach', root); if (matchMedia('(max-width:899px)').matches) { c.classList.add('ctop'); t.insertBefore(c, t.firstChild); } }
  const coach = $('#coach', root), actions = $('#actions', root), tx = $('#tx', root), stepper = $('#stepper', root), sess = $('.tsess', root);
  // une position ouverte depuis la liste : ce qui la précède se rejoue tout seul, on te la demande, puis la ligne continue
  const res = new Map<string, boolean>(), typed = new Set<string>(one ? pathTo(one).slice(0, -1).map(c => c.id) : []), segRes: boolean[] = [];
  let si = 0, S: Seg, path: TrunkCard[] = [], ki = 0, C: TrunkCard, game = new Chess(), last: Move | null = null;
  let phase: 'auto' | 'ask' | 'done' = 'auto', tries = 0, hinted = 0, segBad = new Set<string>(), edge: { uci: string; san: string; f: number; q?: 'weak' | 'best'; top?: 1 } | undefined, alive = true, swap = false, praise: { num: string; idea: string } | null = null;
  const timers = new Set<number>(), wait = (ms: number) => new Promise<void>(r => { const t = window.setTimeout(() => { timers.delete(t); r(); }, ms); timers.add(t); });
  const side = () => (S.path[0] ?? path[0]).side;
  const board = new Board($('#board', root), { movable: () => (phase === 'ask' ? C.side : null), onMove: m => attempt(m) });
  const MOOD: Record<string, Mood> = { you: 'talk', ok: 'happy', bad: 'oops', '': 'idle' };
  const say = (cls: string, lead: string, why: string) => { coach.innerHTML = coachSay(MOOD[cls] ?? 'idle', `<p class="lead ${cls}">${lead}</p>${why ? `<p class="why">${why}</p>` : ''}`); };
  const steps = () => { stepper.innerHTML = segs.map((_, k) => `<i class="${k < segRes.length ? (segRes[k] ? 'ok' : 'bad') : k === si ? 'cur' : ''}"></i>`).join(''); };
  /** Le numéro du dernier coup joué sur le plateau, façon « 3.Bc4 » ou « 3…e6 ». */
  const lastNum = () => (last ? numbered(game.history().length - 1, last.san) : '');
  const kindCount = (k: Seg['kind']) => segs.filter(x => x.kind === k).length, kindRank = (k: Seg['kind']) => segs.slice(0, si + 1).filter(x => x.kind === k).length;
  function title() {
    const end = S.path[S.path.length - 1], name = families().find(f => f.ids.includes(end.sys))?.name ?? SYS_NAME.get(end.sys) ?? '';
    if (S.kind === 'redo') header('On la refait', name);
    else if (S.kind === 'line') header(`Ligne ${kindRank('line')} sur ${kindCount('line')}`, name);
    else header(`Partie ${kindRank('game')} sur ${kindCount('game')}`, `${name} · révision`);
  }
  const seeLine = (line: string) => `<a class="btn" href="#/l/${line}/explore?r=${encodeURIComponent(location.hash)}">Voir la ligne</a>`;
  /** Faut-il te demander ce coup, ou le rejouer tout seul ? */
  const mustAsk = (c: TrunkCard) => (S.ask ? S.ask.has(c.id) : !typed.has(c.id));

  function startSeg() {
    if (si >= segs.length) return finish();
    S = segs[si]; path = [...S.path]; ki = 0; segBad = new Set(); game = new Chess(); last = null; edge = undefined; praise = null; tx.innerHTML = ''; if (hright) hright.innerHTML = '';
    board.set(game, side(), null); title(); steps(); actions.className = 'actions'; actions.innerHTML = '';
    if (!mustAsk(path[0])) { phase = 'auto'; say('', 'Le début se rejoue', S.kind === 'line' ? 'Tu reprends la main là où la ligne change.' : S.kind === 'game' ? 'Tu reprends la main dès que la partie change.' : 'Tu reprends la main à la position à revoir.'); }
    void advance();
  }
  /** Amène la position de la fiche suivante (le coup adverse d'abord), puis la demande ou la rejoue. */
  async function advance(): Promise<void> {
    if (!alive) return;
    if (ki >= path.length) {
      // en partie, après le chemin prévu, l'adversaire tire la suite au sort parmi ce que tu as déjà appris
      const e = S.kind === 'game' ? drawReply(path[path.length - 1], stateOf) : null;
      if (!e) return endSeg();
      path.push(e.to); edge = e.via ?? e;
    } else edge = path[ki].via;
    C = path[ki]; const auto = !mustAsk(C);
    if (auto) phase = 'auto';
    if (edge) { await wait(auto ? 200 : 320); if (!alive) return; last = tryMove(game, uciToObj(edge.uci)); board.set(game, C.side, last, true, auto);
      // un coup adverse moins bon porte sa marque sur sa case, comme dans les cours
      if (!auto && last && edge.q === 'weak') board.mark({ sq: last.to, text: '?', cls: 'mistake', label: 'Coup moins bon de ton adversaire' }); }
    // garde-fou : la position du plateau doit être celle de la fiche (une transposition y arrive par un autre chemin)
    if (game.fen().split(' ').slice(0, 4).join(' ') !== C.fen.split(' ').slice(0, 4).join(' ')) { game = new Chess(C.fen); last = null; board.set(game, C.side, null); }
    if (auto) { await wait(200); if (!alive) return; last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true, true); ki++; return advance(); }
    ask();
  }
  function ask() {
    phase = 'ask'; tries = 0; hinted = 0; tx.innerHTML = ''; if (hright) hright.innerHTML = ''; sess.dataset.card = C.id;
    if (!last) board.set(game, C.side, null);
    const via = last ? esc(viaText(lastNum(), edge)) : 'Ton premier coup.';
    // après un coup nouveau trouvé seul : le coach dit en une phrase ce qu'il faisait, pendant que tu cherches le suivant
    if (praise) say('ok', `Bien, ${esc(praise.num)} !`, `${esc(praise.idea)}</p><p class="why">${via}`); else say('you', `<i class="stm ${C.side}"></i>À toi`, via);
    praise = null;
    actions.className = 'actions'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button>`;
  }
  /** Le verdict. Un coup su trouvé du premier coup : on enchaîne sans s'arrêter. Sinon l'idée en une phrase, et « Continuer ». */
  function settle(ok: boolean, played: Move | null) {
    phase = 'done'; typed.add(C.id);
    const st = stateOf(C), wasNew = cardStatus(st) === 'new';
    if (!res.has(C.id)) { res.set(C.id, ok); if (S.kind !== 'redo' && shouldReschedule(st, ok)) { (store.state.trunk ??= {})[C.id] = reviewCard(st, ok); save(); syncSoon(); } }
    if (!ok) segBad.add(C.id);
    // un autre coup qui se vaut : on le dit, puis le plateau reprend le coup du cours pour que la suite soit la bonne
    swap = ok && !!played && uciOf(played) !== C.uci;
    // un bon coup n'arrête rien : l'adversaire répond tout de suite, comme sur le plateau des cours
    if (ok && !swap) { actions.innerHTML = ''; praise = wasNew && C.idea ? { num: lastNum(), idea: C.idea } : null; return next(); }
    const mine = lastNum();
    if (swap) say('ok', 'Ça se joue aussi', `Le cours joue ${esc(numbered(game.history().length - 1, C.san))}. ${esc(C.idea)}`);
    else say('', `La réponse : ${esc(mine)}`, esc(C.idea));
    // la réponse donnée, la ligne entière du cours est à un geste (et la croix de la ligne ramène ici)
    actions.className = 'actions tduo'; actions.innerHTML = `${seeLine(C.line)}<button class="btn pri" id="bNext">Continuer</button>`;
  }
  function attempt(m: Move) {
    if (phase !== 'ask') return;
    if (trunkOk(C, uciOf(m))) { last = tryMove(game, m); board.set(game, C.side, last, true); board.flash(m.to, 'good'); settle(tries === 0 && hinted < 2, m); return; }
    tries++; board.set(game, C.side, last); board.flash(m.to, 'bad');
    if (tries >= 2) return reveal();
    const why = BR[C.line].br.wrong?.[C.k]?.[uciOf(m)];   // une faute que tout le monde fait ici : le coach dit pourquoi
    say('bad', why ? 'Erreur classique' : 'Pas ce coup-là', why ? esc(why) : 'Essaie encore une fois.'); actions.className = 'actions tduo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bShow">Réponse</button>`;
  }
  /** Montre le coup du cours et le joue sur le plateau. */
  function reveal() { tries = Math.max(tries, 1); last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true); SFX.bad?.(); settle(false, null); }
  function hint() { hinted++; const u = C.uci; board.hint(hinted >= 2 ? [u.slice(0, 2), u.slice(2, 4)] : [u.slice(0, 2)]); }
  function next() {
    if (phase !== 'done') return; phase = 'auto';   // un double appui sur « Continuer » ne saute pas une position
    if (swap) { swap = false; game.undo(); last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true); } ki++; void advance(); }
  /** La fin d'une ligne ou d'une partie : ce que les adversaires jouent ensuite, en flèches sur le plateau. */
  function endSeg() {
    phase = 'done'; segRes[si] = !segBad.size; if (hright) hright.innerHTML = '';
    // une position ratée : sa ligne repasse une fois en fin de séance, où l'on ne te redemande qu'elle (sans changer sa date)
    if (segBad.size && (S.kind === 'line' || S.kind === 'game')) { const lastBad = Math.max(...path.map((c, k) => (segBad.has(c.id) ? k : -1))); segs.push({ kind: 'redo', path: path.slice(0, lastBad + 1), ask: new Set(segBad) }); }
    steps();
    if (S.kind === 'redo') { si++; return startSeg(); }
    const end = path[path.length - 1], reps = end.reps, nextSeg = segs[si + 1];
    if (reps.length) board.overlay({ arrows: reps.map(r => ({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), cls: 'plan' })), badges: reps.map(r => ({ sq: r.uci.slice(2, 4), text: `${r.p} %`, cls: 'freq', label: `${r.san}, ${r.p} % des parties` })) });
    const n = game.history().length, stop = S.kind === 'game' && edgesOf(end).length ? 'Tu n\'as pas encore appris la suite.' : '';
    const said = [praise ? esc(praise.idea) : '', reps.length ? `Ensuite, le plus joué est ${esc(numbered(n, reps[0].san))}.` : '', stop].filter(Boolean); praise = null;
    say(segBad.size ? '' : 'ok', S.kind === 'line' ? 'Fin de la ligne' : 'Fin de la partie', said.join('</p><p class="why">'));
    if (!segBad.size) SFX.done();

    tx.innerHTML = reps.length ? `<div class="tiles">${reps.slice(0, 2).map(r => `<div class="surf tile t2 padded"><h2>${esc(numbered(n, r.san))}</h2><span class="tn">${r.p} %</span><small>des parties</small></div>`).join('')}</div>` : '';
    actions.className = 'actions tduo'; actions.innerHTML = `${seeLine(end.line)}<button class="btn pri" id="bSeg">${!nextSeg ? 'Terminer' : nextSeg.kind === 'line' ? 'Ligne suivante' : nextSeg.kind === 'game' ? 'Partie suivante' : 'Revoir mes erreurs'}</button>`;
  }
  /** La fin d'une séance : ce que tu viens de faire, et la suite, tout de suite. Rien n'attend demain : « Continuer » enchaîne. */
  function finish() {
    phase = 'done'; const total = res.size; if (total) markActive();
    const good = [...res.values()].filter(Boolean).length, n = trunkNow(); if (hright) hright.innerHTML = '';
    header(total ? 'Séance terminée' : 'Rien à faire ici', total ? `${plural(total, 'coup')} à toi` : '');
    // la suite : d'abord ce qui reste au même endroit (l'ouverture ou le groupe choisi), sinon l'ouverture qui en a le plus besoin
    const fam = (id: string) => families().find(f => f.ids.includes(id)), hereIds = sysIds ?? (one ? fam(one.sys)?.ids ?? [one.sys] : undefined);
    const here = hereIds ? planParts({ games: reviewTargets(tree().filter(inScope(hereIds)), stateOf).length, lines: learnLines(linesOf(hereIds), stateOf, SESSION_SIZE).length }) : [];
    const day = planCount(), dayParts = planParts(day), hereFam = hereIds ? fam(hereIds[0]) : undefined, same = (href: string) => href === location.hash;
    const nxt = here.length && hereIds ? { href: one ? `#/seance?o=${one.sys}` : location.hash, name: hereFam && hereIds.every(id => hereFam.ids.includes(id)) ? hereFam.name : 'Ce groupe', parts: here }
      : dayParts.length ? { href: '#/seance', name: day.name, parts: dayParts }
      : { href: '#/seance', name: 'Parties libres', parts: ['Tout est vu : pour garder la main'] };
    root.innerHTML = `<div class="tend"><div class="tiles">
      ${total ? `<div class="surf tile padded thero"><h2>Coups trouvés du premier coup</h2><span class="tn">${good} sur ${total}</span></div>` : ''}
      <div class="surf tile t2 padded"><h2>Ton tronc</h2><span class="tn">${n.known}</span><small>sur ${plural(n.total, 'position')}</small></div>
      <div class="surf tile t2 padded"><h2>À découvrir</h2><span class="tn">${n.fresh}</span><small>${n.fresh > 1 ? 'positions' : 'position'}</small></div>
      <div class="surf tile padded"><h2>Ensuite</h2><span class="tn tname">${esc(nxt.name)}</span><small>${nxt.parts.join(' · ')}</small></div>
    </div></div><div class="tendact"><a class="btn" href="${back}">Terminer</a><a class="btn pri"${same(nxt.href) ? ' data-again' : ''} href="${nxt.href}">Continuer</a></div>`;
  }
  const onClick = (e: Event) => {
    // « Encore une » : la même adresse, donc on relance la page à la main
    if ((e.target as HTMLElement).closest('a[data-again]')) { e.preventDefault(); window.dispatchEvent(new HashChangeEvent('hashchange')); return; }
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    if (b.id === 'bHint') hint(); else if (b.id === 'bShow') reveal(); else if (b.id === 'bNext') next(); else if (b.id === 'bSeg' && phase === 'done') { phase = 'auto'; si++; startSeg(); } };
  root.addEventListener('click', onClick);
  const onKey = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === 'ArrowRight') && phase === 'done') { const b = root.querySelector<HTMLButtonElement>('#bNext,#bSeg'); if (b) { e.preventDefault(); b.click(); } } };
  window.addEventListener('keydown', onKey);
  startSeg();
  return () => { alive = false; for (const t of timers) clearTimeout(t); root.removeEventListener('click', onClick); window.removeEventListener('keydown', onKey); if (hright) hright.innerHTML = ''; };
}
/** Ce qui t'attend à une date : l'ouverture du jour, ses parties de révision et ses lignes nouvelles. */
function planCount(now = Date.now()): { name: string; lines: number; games: number } {
  const o = todayOpening(now); if (!o) return { name: '', lines: 0, games: 0 };
  return { name: o.name, games: reviewTargets(tree().filter(inScope(o.ids)), stateOf, now).length, lines: learnLines(linesOf(o.ids), stateOf, SESSION_SIZE).length };
}
const planParts = (q: { lines: number; games: number }) => [q.games ? `${plural(q.games, 'partie')} à réviser` : '', q.lines ? `${plural(q.lines, 'ligne')} à apprendre` : ''].filter(Boolean);
/** Une fiche sue, pour les écrans qui veulent le savoir sans connaître l'état. */
export const knownCard = (c: TrunkCard) => cardKnown(stateOf(c));
