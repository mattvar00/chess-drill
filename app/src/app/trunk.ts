/**
 * Le tronc à l'écran : la séance du jour (une position, un coup), la liste des positions d'une ouverture,
 * et ce que l'onglet Ouvertures en montre. Une seule porte d'entrée : le bouton « Séance du jour ».
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { SESSION_SIZE, cardKnown, cardState, cardStatus, reviewCard, sessionQueue, trunk, trunkCount, trunkOf, trunkOk, type TrunkCard } from '../core/trunk';
import type { PosState, System } from '../core/types';
import { Board, miniFen } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { coachSay, type Mood } from '../ui/coach';
import { SFX } from '../ui/sound';
import { BR, markActive, save, store } from './store';
import { syncSoon } from './api';

const stateOf = (c: TrunkCard): PosState | undefined => cardState(c, store.state.trunk, store.state.br);
const pctOf = (p: number) => { const v = p * 100; return (v >= 10 ? Math.round(v) : v >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 10) / 10).toString().replace('.', ',') + ' %'; };
const sideName = (c: TrunkCard) => (c.side === 'w' ? 'les Blancs' : 'les Noirs');
/** « 3.Bc4 » ou « 3…e6 » : le coup joué au demi-coup `ply` (compté depuis zéro). */
const numbered = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '…'}${san}`;

/** Où tu en es, pour tout le tronc ou pour un ensemble de cours. */
export function trunkNow(sysIds?: string[]) {
  const cards = sysIds ? sysIds.flatMap(id => trunkOf(id)) : trunk();
  return { cards, ...trunkCount(cards, stateOf) };
}
/** La séance qui t'attend aujourd'hui. */
export const todayQueue = () => sessionQueue(trunk(), stateOf);

/* ---------- l'onglet Ouvertures ---------- */
/** En haut de la liste : ton tronc, en un chiffre et une barre. */
export function trunkTiles(): string {
  const n = trunkNow(), w = n.total ? Math.round(100 * n.known / n.total) : 0;
  return `<div class="tiles ttiles"><div class="surf tile padded"><h2>Ton tronc</h2><span class="tn">${n.known}</span><small>sur ${plural(n.total, 'position')} que tu rencontres vraiment</small>
    <span class="obar" aria-hidden="true"><i style="--w:${w}%"></i></span></div></div>`;
}
/** Le socle de la liste : un seul bouton. */
export function trunkDock(): string {
  const q = todayQueue(), n = trunkNow();
  const label = q.length ? `<b>Séance du jour</b><small>${plural(q.length, 'position')} · ${Math.max(1, Math.round(q.length * 5 / SESSION_SIZE))} min</small>`
    : `<b>Ouvertures à jour</b><small>${n.tomorrow ? `${plural(n.tomorrow, 'position')} à revoir demain` : 'Rien à revoir pour l\'instant'}</small>`;
  return `<div class="cdock"><a class="btn pri cgo${q.length ? '' : ' calm'}" href="#/seance">${label}</a></div>`;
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
    ${cards.length ? `<div class="cdock"><a class="btn pri cgo" href="#/seance?o=${systems[0].id}"><b>Séance sur cette ouverture</b><small>${plural(Math.min(SESSION_SIZE, cards.length), 'position')}${n.due + n.fresh ? '' : ' · tout est su, on révise'}</small></a></div>` : ''}`;
}

/* ---------- la séance ---------- */
/**
 * Une séance sur une ouverture ou sur tout un groupe, lancée d'un geste depuis la liste : ses positions à revoir et ses nouvelles d'abord ;
 * si tout est su, celles que tu n'as pas revues depuis le plus longtemps.
 */
function openingQueue(sysIds: string[]): TrunkCard[] {
  const cards = sysIds.flatMap(id => trunkOf(id)), q = sessionQueue(cards, stateOf, Date.now(), SESSION_SIZE, SESSION_SIZE);
  if (q.length >= Math.min(SESSION_SIZE, cards.length)) return q;
  const rest = cards.filter(c => !q.includes(c)).sort((a, b) => (stateOf(a)?.due ?? 0) - (stateOf(b)?.due ?? 0));
  return [...q, ...rest].slice(0, SESSION_SIZE);
}
/**
 * Une séance : une position à la fois, un seul coup à trouver. `only` : une seule fiche, ouverte depuis la liste.
 * `header` met à jour le titre et le sous-titre de la page.
 */
export function mountTrunkSession(root: HTMLElement, header: (title: string, sub: string) => void, scope: { only?: string; sys?: string[]; back?: string } = {}): () => void {
  const { only, sys: sysIds } = scope;
  const first = only ? trunk(0).filter(c => c.id === only) : sysIds ? openingQueue(sysIds) : todayQueue();
  if (only && !first.length) { location.replace('#/rep'); return () => { /* rien à nettoyer */ }; }
  const back = scope.back ?? (only ? `#/t/${first[0].sys}` : '#/rep');
  const hright = document.getElementById('hright');
  root.innerHTML = `<div class="trainer cours tsess"><div class="tboard"><div id="board"></div><div class="stepper" id="stepper"></div></div>
    <div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div id="tx"></div><div class="actions" id="actions"></div></div></div></div>`;
  // sur téléphone, le coach parle au-dessus du plateau, comme dans les cours
  { const t = $('.tsess', root), c = $('#coach', root); if (matchMedia('(max-width:899px)').matches) { c.classList.add('ctop'); t.insertBefore(c, t.firstChild); } }
  const coach = $('#coach', root), actions = $('#actions', root), tx = $('#tx', root), stepper = $('#stepper', root);
  const queue = [...first], total = first.length, res = new Map<string, boolean>(), again = new Set<string>();
  let i = 0, C: TrunkCard, game = new Chess(), last: Move | null = null, phase: 'ask' | 'done' = 'ask', tries = 0, hinted = 0;
  const board = new Board($('#board', root), { movable: () => (phase === 'ask' ? C.side : null), onMove: m => attempt(m) });
  const MOOD: Record<string, Mood> = { you: 'talk', ok: 'happy', bad: 'oops', '': 'idle' };
  const say = (cls: string, lead: string, why: string) => { coach.innerHTML = coachSay(MOOD[cls] ?? 'idle', `<p class="lead ${cls}">${lead}</p>${why ? `<p class="why">${why}</p>` : ''}`); };
  const steps = () => { stepper.innerHTML = first.map((c, k) => `<i class="${res.has(c.id) ? (res.get(c.id) ? 'ok' : 'bad') : k === Math.min(i, total - 1) && i < total ? 'cur' : ''}"></i>`).join(''); };

  function load() {
    if (i >= queue.length) return finish();
    C = queue[i]; phase = 'ask'; tries = 0; hinted = 0; tx.innerHTML = ''; $('.tsess', root).dataset.card = C.id;
    // la position : la variante du cours rejouée jusqu'à la fiche, pour avoir le dernier coup adverse à montrer
    game = new Chess(); last = null; for (const m of BR[C.line].br.moves.slice(0, C.k)) last = tryMove(game, uciToObj(m.uci));
    board.set(game, C.side, last, i > 0 || !!last);
    header(only ? 'Une position' : i < total ? `Position ${i + 1} sur ${total}` : 'On la refait', `${pctOf(C.p)} de tes parties avec ${sideName(C)}`);
    say('you', `<i class="stm ${C.side}"></i>À toi`, last ? `Il vient de jouer ${esc(numbered(C.ply - 1, last.san))}.` : 'Ton premier coup.');
    actions.className = 'actions'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button>`;
    if (hright) hright.innerHTML = '';
    steps();
  }
  /** Le verdict, l'idée en une phrase, puis les deux boutons. */
  function answer(ok: boolean, played: Move | null) {
    phase = 'done';
    if (!res.has(C.id)) { res.set(C.id, ok); (store.state.trunk ??= {})[C.id] = reviewCard(stateOf(C), ok); save(); syncSoon(); if (!ok && !only) again.add(C.id); }
    const mine = numbered(C.ply, C.san);
    if (ok && played && uciOf(played) !== C.uci) say('ok', 'Ça se joue aussi', `Le cours joue ${esc(mine)}. ${esc(C.idea)}`);
    else if (ok) say('ok', 'Bon coup', esc(C.idea));
    else say('', `La réponse : ${esc(mine)}`, esc(C.idea));
    actions.className = C.reps.length ? 'actions tduo' : 'actions';
    actions.innerHTML = `${C.reps.length ? '<button class="btn" id="bThen">Et ensuite ?</button>' : ''}<button class="btn pri" id="bNext">Continuer</button>`;
    // la réponse donnée, la ligne entière du cours est à un geste (et la croix de la ligne ramène ici)
    if (hright) hright.innerHTML = `<a class="hchip" href="#/l/${C.line}/explore?r=${encodeURIComponent(location.hash)}">Voir la ligne</a>`;
    steps();
  }
  function attempt(m: Move) {
    if (phase !== 'ask') return;
    if (trunkOk(C, uciOf(m))) { last = tryMove(game, m); board.set(game, C.side, last, true); board.flash(m.to, 'good'); answer(tries === 0 && hinted < 2, m); return; }
    tries++; board.set(game, C.side, last); board.flash(m.to, 'bad');
    if (tries >= 2) return reveal();
    say('bad', 'Pas ce coup-là', 'Essaie encore une fois.'); actions.className = 'actions tduo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bShow">Réponse</button>`;
  }
  /** Montre le coup du cours et le joue sur le plateau. */
  function reveal() { tries = Math.max(tries, 1); last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true); SFX.bad?.(); answer(false, null); }
  /** Ce que jouent ensuite les adversaires : des flèches sur le plateau, et si tu connais la suite. */
  function then() {
    const after = game.fen(), known = new Set(trunk(0).map(c => c.fen.split(' ').slice(0, 4).join(' ')));
    board.set(game, C.side, last);
    board.overlay({ arrows: C.reps.map(r => ({ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), cls: 'plan' })), badges: C.reps.map(r => ({ sq: r.uci.slice(2, 4), text: `${r.p} %`, cls: 'freq', label: `${r.san}, ${r.p} % des parties` })) });
    const top = C.reps[0];
    say('', 'Et ensuite ?', `À ton niveau, le plus joué est ${esc(numbered(C.ply + 1, top.san))}.`);
    tx.innerHTML = `<div class="tiles">${C.reps.slice(0, 2).map(r => { const g = new Chess(after); tryMove(g, uciToObj(r.uci)); const k = known.has(g.fen().split(' ').slice(0, 4).join(' '));
      return `<div class="surf tile t2 padded"><h2>${esc(numbered(C.ply + 1, r.san))}</h2><span class="tn">${r.p} %</span><small>${k ? 'tu connais la suite' : 'hors du tronc : trop rare'}</small></div>`; }).join('')}</div>`;
    actions.className = 'actions'; actions.innerHTML = '<button class="btn pri" id="bNext">Continuer</button>';
  }
  function hint() { hinted++; const u = C.uci; board.hint(hinted >= 2 ? [u.slice(0, 2), u.slice(2, 4)] : [u.slice(0, 2)]); }
  function next() {
    i++;
    // une position ratée repasse une fois en fin de séance, sans changer sa date de révision
    if (i >= queue.length && again.size) { for (const id of again) { const c = first.find(x => x.id === id); if (c) queue.push(c); } again.clear(); }
    load();
  }
  function finish() {
    phase = 'done'; if (total) markActive();
    const good = [...res.values()].filter(Boolean).length, n = trunkNow();
    const tom = sessionQueue(trunk(), stateOf, Date.now() + 86400000), tomDue = tom.filter(c => !!stateOf(c)?.reps).length;
    header(total ? 'Séance terminée' : 'Ouvertures à jour', total ? plural(total, 'position') : ''); if (hright) hright.innerHTML = '';
    // encore une : la même porte, tout de suite (pour une position jouée seule : la séance de son ouverture)
    const more = only ? `<a class="btn" href="#/seance?o=${first[0].sys}">Son ouverture</a>` : sysIds || todayQueue().length ? `<a class="btn" data-again href="${location.hash}">Encore une</a>` : '';
    root.innerHTML = `<div class="tend"><div class="tiles">
      ${total ? `<div class="surf tile padded thero"><h2>Positions réussies</h2><span class="tn">${good} sur ${total}</span></div>` : '<div class="surf tile padded thero"><h2>Aujourd\'hui</h2><span class="tn">Rien à revoir</span></div>'}
      <div class="surf tile t2 padded"><h2>Ton tronc</h2><span class="tn">${n.known}</span><small>sur ${plural(n.total, 'position')}</small></div>
      <div class="surf tile t2 padded"><h2>Demain</h2><span class="tn">${tom.length}</span><small>${tom.length ? (tomDue ? `dont ${tomDue} à revoir` : 'nouvelles positions') : 'rien à revoir'}</small></div>
      ${n.fresh ? `<div class="surf tile padded"><h2>Reste à découvrir</h2><p class="tline">${plural(n.fresh, 'position')} : les plus fréquentes arrivent en premier, quatre par séance.</p></div>` : ''}
    </div></div><div class="tendact">${more}<a class="btn pri" href="${back}">Terminer</a></div>`;
  }
  const onClick = (e: Event) => {
    // « Encore une » : la même adresse, donc on relance la page à la main
    if ((e.target as HTMLElement).closest('a[data-again]')) { e.preventDefault(); window.dispatchEvent(new HashChangeEvent('hashchange')); return; }
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    if (b.id === 'bHint') hint(); else if (b.id === 'bShow') reveal(); else if (b.id === 'bThen') then(); else if (b.id === 'bNext') next(); };
  root.addEventListener('click', onClick);
  const onKey = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === 'ArrowRight') && phase === 'done' && root.querySelector('#bNext')) { e.preventDefault(); next(); } };
  window.addEventListener('keydown', onKey);
  load();
  return () => { root.removeEventListener('click', onClick); window.removeEventListener('keydown', onKey); if (hright) hright.innerHTML = ''; };
}
/** Une fiche sue, pour les écrans qui veulent le savoir sans connaître l'état. */
export const knownCard = (c: TrunkCard) => cardKnown(stateOf(c));
