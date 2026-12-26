/** Onglet Parties (statistiques, liste) et revue d'une partie. */
import { Chess, tryMove, uciToObj } from '../core/chess';
import { buildFault, type Fault } from '../core/analysis';
import { CLASS, NOTABLE, commentMove, ecoName, evalText, reviewGame, type ReviewClass } from '../core/review';
import { byDay } from '../core/stats';
import type { Game } from '../core/types';
import { Board } from '../ui/board';
import { VS_LAST } from '../core/versus';
import { bindPlayerCard, playerCardHtml } from './player';
import { loopUrl } from './loop';
import { advantageChart, bindChart, eloChart, setAdvantageCursor } from '../ui/charts';
import { $, esc, icon, plural } from '../ui/dom';
import { countUp, drawIn } from '../ui/motion';
import { BR, store } from './store';
import { fullGame } from './api';
import { refreshGames } from './quick';
import { devOk, refBranch, inOpening } from '../core/drill';
import { shortName } from './path';
import { explorerSlot } from './explorer';
import { tight } from '../ui/coach';
import { arenaUrl, troubleIn } from './arena';
import { here } from './nav';

const chev = icon('chev', 'chev');
const RES: Record<string, string> = { W: 'Victoire', D: 'Nulle', L: 'Défaite' };
const TC: Record<string, string> = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapide', daily: 'Par jour' };
const day = (t: number, long = false) => new Date(t * 1000).toLocaleDateString('fr-FR', long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' });
const num = (i: number) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}`;
export const gameUrl = (id: string, ply?: number, back?: string) => `#/partie/${encodeURIComponent(id)}${ply != null || back ? '?' + new URLSearchParams({ ...(ply != null ? { i: String(ply) } : {}), ...(back ? { r: back } : {}) }) : ''}`;
/* ---------- onglet Progrès ---------- */
let period = 90, cadence = 'all', shown = 30;
/** Les deux vues de Progrès : la carte joueur et ses chiffres, la liste des parties. */
export type PTab = 'bilan' | 'parties';
let ptab: PTab = 'bilan';
const PERIODS = [[7, '7 jours'], [30, '30 jours'], [90, '90 jours']] as const;
/** Parties de la période et de la cadence choisies, les plus récentes d'abord. */
const inScope = () => { const cut = period ? Date.now() / 1000 - period * 86400 : 0; return store.games.filter(g => g.t >= cut && !store.state.ignored[g.id] && (cadence === 'all' || g.tc === cadence)).sort((a, b) => b.t - a.t); };
export function gameRow(g: Game, back?: string) {
  return `<a class="rowi" href="${gameUrl(g.id, undefined, back)}"><span class="chip ${g.color}" role="img" aria-label="${g.color === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'}"></span>
    <span class="body"><b>${esc(g.opp)} <span class="dim">${g.oppElo || ''}</span></b><small>${[opName(g), day(g.t), TC[g.tc] ?? g.tc].filter(Boolean).map(esc).join(', ')}</small></span>
    ${g.st?.acc != null ? `<span class="acc a-${g.res}" title="Ta précision">${g.st.acc}</span>` : ''}<span class="res res-${g.res}">${RES[g.res]}</span>${chev}</a>`;
}
/** L'en-tête de Progrès : le titre, et le bouton qui va chercher tout de suite tes dernières parties sur Chess.com. */
const progHead = () => `<header class="pagehead proghead"><h1>Progrès</h1><button type="button" class="btn pri upd" id="bPull">${icon('refresh')}<span>Mettre à jour</span></button></header><p class="pullst" id="pullSt" role="status" hidden></p>`;
function bindPull(root: HTMLElement) {
  const b = root.querySelector<HTMLButtonElement>('#bPull'); if (!b) return;
  b.onclick = async () => { const st = $('#pullSt', root); b.disabled = true; b.classList.add('busy'); st.hidden = false; st.textContent = 'Je regarde sur Chess.com…';
    const n = await refreshGames(true); b.disabled = false; b.classList.remove('busy');
    if (n < 0) { st.textContent = 'Chess.com ne répond pas. Réessaie dans un instant.'; return; }
    if (n > 0) { viewGames(root); const s2 = $('#pullSt', root); s2.hidden = false; s2.textContent = `${plural(n, 'nouvelle partie', 'nouvelles parties')}. Le moteur les analyse maintenant.`; }
    else st.textContent = 'Tu es à jour : aucune nouvelle partie.'; };
}
/** Tes rapides analysées, de la plus ancienne à la plus récente. */
const rapids = () => store.games.filter(g => !store.state.ignored[g.id] && g.tc === 'rapid' && g.wp?.length).sort((a, b) => a.t - b.t);
/** Progrès : la carte joueur (app/player.ts), ton Elo, tes victoires et tes jours de jeu, puis toutes tes parties. */
function progressHtml(): string {
  const G = rapids(), all = store.games.filter(g => g.tc === 'rapid' && g.myElo).sort((a, b) => a.t - b.t), now = G.slice(-VS_LAST);
  const pts = all.map(g => ({ t: g.t, e: g.myElo! })), d = pts.length ? pts[pts.length - 1].e - pts[0].e : 0;
  const elo = pts.length >= 3 ? `<section class="surf card padded tile"><div class="elohead"><div><span class="tl">Elo en rapide</span><b>${pts[pts.length - 1].e}</b></div><span class="res ${d >= 0 ? 'res-W' : 'res-L'}">${d >= 0 ? '+' : '−'}${Math.abs(d)}</span></div>${eloChart(pts)}</section>` : '';
  const part = (l: Game[], r: string) => l.filter(g => g.res === r).length, line = (t: string, l: Game[]) => { const w = part(l, 'W'), n = part(l, 'D'), x = part(l, 'L'); return l.length ? `<div class="wl"><span>${t}</span><div class="wdl-bar" role="img" aria-label="${w} gagnées, ${n} nulles, ${x} perdues">${[['w', w], ['d', n], ['l', x]].map(([k, v]) => v ? `<i class="${k}" style="flex:${v}"></i>` : '').join('')}</div><b>${Math.round(100 * w / l.length)} %</b></div>` : ''; };
  const D = byDay(store.games.filter(g => !store.state.ignored[g.id]), 28), top = Math.max(1, ...D.map(x => x.n)), played = D.filter(x => x.n).length;
  const tiles = [now.length >= 10 ? `<section class="surf card tile t2"><span class="tl">Victoires</span><div class="wls">${line('Total', now)}${line('Blancs', now.filter(g => g.color === 'w'))}${line('Noirs', now.filter(g => g.color === 'b'))}</div></section>` : '',
    played ? `<section class="surf card tile t2"><span class="tl">4 semaines</span><div class="heat" role="img" aria-label="Parties par jour sur 28 jours, jusqu'à ${top} en une journée">${D.map((x, i) => `<i style="--i:${i}${x.n ? `;--v:${Math.max(0.25, x.n / top).toFixed(2)}` : ''}"></i>`).join('')}</div><small>${plural(played, 'jour joué', 'jours joués')}</small></section>` : ''].filter(Boolean);
  return `${playerCardHtml(G)}<div class="tiles">${elo}${tiles.length === 1 ? tiles[0].replace('tile t2', 'tile t2 wide') : tiles.join('')}</div>
    <div class="surf card list"><a class="rowi" href="#/progres?v=parties"><span class="ico">${icon('restart')}</span><span class="body"><b>Toutes tes parties</b><small>${plural(store.games.length, 'partie')}</small></span>${icon('chev', 'chev')}</a></div>`;
}
/** Le nom de l'ouverture d'une partie : celui de ton cours quand elle en suit un (le même partout dans l'app), sinon celui de chess.com. */
const opName = (g: Game) => { const id = g.a?.branches?.[0], t = id && BR[id] && (g.a.status !== 'gap' || inOpening(g, BR)) ? BR[id].sys.titre : ''; if (!t) return ecoName(g.eco); const [a, ...r] = t.split(' : '); return shortName(r.length && /^les autres$/i.test(a.trim()) ? r.join(' : ') : a); };

export function viewGames(root: HTMLElement, tab?: PTab) {
  if (tab) ptab = tab;
  if (!store.games.length) {
    root.innerHTML = `${progHead()}<section class="empty"><p>Tes parties apparaissent ici après la première analyse de nuit, ou tout de suite avec « Mettre à jour ».</p></section>`; bindPull(root); return;
  }
  const tcs = [...new Set(store.games.map(g => g.tc))].filter(t => TC[t]);
  // On ne propose une période que si elle laisse de côté des parties : sinon elle afficherait la même chose que « Tout ».
  const oldest = Math.min(...store.games.map(g => g.t)), ageDays = (Date.now() / 1000 - oldest) / 86400;
  const periods: (readonly [number, string])[] = [...PERIODS.filter(([d]) => ageDays > d), [0, 'Tout']];
  if (!periods.some(([d]) => d === period)) period = 0;
  if (cadence !== 'all' && !tcs.includes(cadence)) cadence = 'all';
  if (ptab === 'bilan') { root.innerHTML = `${progHead()}${progressHtml()}`; bindPull(root); bindPlayerCard(root, rapids()); root.querySelectorAll<HTMLElement>('.chart.elo').forEach(el => bindChart(el));
    drawIn(root, `progres:${store.games.length}`, '.vs-fig, .chart.elo, .wls, .heat, .elohead b', el => { if (el.matches('.elohead b')) countUp(el, Math.max(0, +el.textContent! - 60), +el.textContent!, 1100); }); return; }
  const list = inScope();
  const pickOne = (name: string, label: string, opts: readonly (readonly [string | number, string])[], cur: string | number) => `<label class="pickl"><span class="sr">${label}</span><select data-${name}>${opts.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('')}</select>${icon('chev')}</label>`;
  const filters = `<div class="frow1">${periods.length > 1 ? pickOne('period', 'Période', periods.map(([v, l]) => [v, v ? l : 'Toute la période'] as const), period) : ''}${tcs.length > 1 ? pickOne('tc', 'Cadence', [['all', 'Toutes cadences'], ...tcs.map(x => [x, TC[x]] as const)], cadence) : ''}</div>`;
  root.innerHTML = `
    ${filters}
    ${list.length ? `<div class="surf card list" id="glist">${list.slice(0, shown).map(g => gameRow(g, '#/progres?v=parties')).join('')}</div>
      ${list.length > shown ? `<button class="btn block" id="bMore">Afficher ${Math.min(30, list.length - shown)} parties de plus</button>` : ''}` : '<p class="empty">Aucune partie sur cette période.</p>'}`;
  root.querySelector<HTMLSelectElement>('[data-period]')?.addEventListener('change', e => { period = +(e.target as HTMLSelectElement).value; shown = 30; viewGames(root); });
  root.querySelector<HTMLSelectElement>('[data-tc]')?.addEventListener('change', e => { cadence = (e.target as HTMLSelectElement).value; shown = 30; viewGames(root); });
  const more = root.querySelector<HTMLButtonElement>('#bMore'); if (more) more.onclick = () => { shown += 30; const y = scrollY; viewGames(root); scrollTo(0, y); };
}

/* ---------- revue d'une partie ---------- */
const label = (k: ReviewClass) => `<span class="cls c-${k}"><i>${CLASS[k][1]}</i>${CLASS[k][0]}</span>`;

/** Titre et sous-titre de la revue. */
export function reviewTitle(id: string): [string, string] {
  const g = store.games.find(x => x.id === id); if (!g) return ['Partie', ''];
  return [`${RES[g.res]} contre ${g.opp}`, [day(g.t, true), TC[g.tc] ?? g.tc, opName(g)].filter(Boolean).join(', ')];
}

export function mountReview(root: HTMLElement, id: string, start: number | null, back: string): () => void {
  let disposed = false, board: Board | null = null, XS: ReturnType<typeof explorerSlot> | null = null;
  const onKey = (e: KeyboardEvent) => { if (XS?.active() || e.target instanceof HTMLInputElement) return; if (e.key === 'ArrowRight') go(+1); if (e.key === 'ArrowLeft') go(-1); };
  let go = (_d: number) => { /* remplacé une fois la partie chargée */ };
  root.innerHTML = `<p class="status">Chargement de la partie…</p>`;
  fullGame(id).then(g => {
    if (disposed) return;
    if (!g) { root.innerHTML = `<section class="empty"><p>Cette partie n'est plus sur cet appareil.</p><a class="btn" href="${back}">Retour</a></section>`; return; }
    if (!g.ev?.length) { root.innerHTML = `<section class="empty"><p>${g.st ? "L'analyse de cette partie n'a pas pu être chargée. Vérifie ta connexion." : "Cette partie n'est pas encore analysée : elle le sera cette nuit. Celles de ta dernière journée le sont tout de suite, dans le débrief."}</p><a class="btn" href="${back}">Retour</a></section>`; return; }
    const ev = g.ev, A = reviewGame({ ...g, ev }), me = g.color, n = A.R.length;
    let i = Math.max(0, Math.min(n, start ?? 0));
    const ref = g.a?.status === 'dev' && !devOk(g) && !store.state.fixed[g.id] ? refBranch(g, BR) : null;
    const mineWp = A.wpW.map(w => (me === 'w' ? w : 100 - w));
    const marks = A.R.filter(r => ['mistake', 'blunder', 'miss', 'brilliant'].includes(r.k)).map(r => ({ i: r.i + 1, cls: r.k, label: `${num(r.i)}${r.m.san} : ${CLASS[r.k][0].toLowerCase()}${r.me === me ? '' : " de l'adversaire"}` }));
    const errs = myErrors(g), hash = gameUrl(g.id, undefined, back), pc = (v: number | null) => v ?? '–';
    // les moments à montrer : tes erreurs d'abord, puis ce qui a le plus compté chez lui ou un beau coup ; quatre au plus, dans l'ordre de la partie
    const mom = [...errs.map(p => A.R[p]).sort((a, b) => b.loss - a.loss), ...A.key.filter(r => !errs.includes(r.i))].slice(0, 4).sort((a, b) => a.i - b.i);
    const lbl = (j: number) => (j ? `${num(j - 1)}${A.M[j - 1].san} : ${Math.round(mineWp[j])} % pour toi` : `Départ : ${Math.round(mineWp[0])} %`);
    /** Un appui près d'un point de la courbe tombe sur ce moment. */
    const snap = (j: number) => { const near = marks.map(m => m.i).sort((a, b) => Math.abs(a - j) - Math.abs(b - j))[0]; return near != null && Math.abs(near - j) <= Math.max(1, n * .05) ? near : j; };
    /** « Analyse » : la partie d'un coup d'oeil. Précision de chacun par phase, courbe, moments clés à toucher, et rejouer ses erreurs à la suite. */
    const analysis = () => { const [title, sub] = reviewTitle(g.id), cols = ([['o', 'Ouverture'], ['m', 'Milieu'], ['e', 'Finale']] as const).filter(([p]) => A.phAcc[p] != null || A.phOpp[p] != null), row = (who: string, cls: string, t: number | null, P: typeof A.phAcc) => `<tr class="${cls}"><th scope="row">${who}</th><td>${pc(t)} %</td>${cols.map(([p]) => `<td>${pc(P[p])}</td>`).join('')}</tr>`;
      const tr = troubleIn(g), links = `${ref ? `<a href="#/seance?l=${ref}&r=${encodeURIComponent(hash)}">Rejouer la ligne</a>` : ''}`;
      return `<div class="anl">
        <header><div class="an-h"><h1>${esc(title)}</h1>${g.url?.startsWith('http') ? `<span class="rvlinks"><a href="${esc(g.url)}" target="_blank" rel="noopener">Chess.com</a></span>` : ''}</div><p class="an-s">${esc(sub)}</p>${links ? `<p class="rvlinks">${links}</p>` : ''}</header>
        <table class="an-t"><thead><tr><th>Précision</th><th scope="col">Partie</th>${cols.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${row('Toi', 'me', A.acc[me], A.phAcc)}${row('Lui', '', A.acc[me === 'w' ? 'b' : 'w'], A.phOpp)}</tbody></table>
        <section><div class="an-h"><h2>Tes chances de gain</h2><a class="an-f" href="#/film/${encodeURIComponent(g.id)}?r=${encodeURIComponent(hash)}">${icon('play')}Le film</a></div>${advantageChart(mineWp, marks, lbl)}</section>
        ${mom.length ? `<section><h2>Moments clés</h2><div class="an-k">${mom.map(r => { const a = Math.round(mineWp[r.i]), b = Math.round(mineWp[r.i + 1]);
          return `<button data-k="${r.i + 1}">${`<span class="cls c-${r.k}"><i>${CLASS[r.k][1]}</i></span>`}<span><b>${num(r.i)}${esc(r.m.san)}</b><small>${CLASS[r.k][0]}${r.me === me ? (r.t != null && r.loss >= 10 ? `, en ${Math.round(r.t)} s` : '') : ' adverse'}</small></span><span class="chg">${Math.abs(a - b) < 3 ? `${b} %` : `${a} %${icon('arrow')}<b class="${b < a ? 'down' : 'up'}">${b} %</b>`}</span>${icon('chev', 'chev')}</button>`; }).join('')}</div></section>` : ''}
        <div class="an-go${tr ? ' two' : ''}">${tr ? `<a class="btn" href="${arenaUrl(tr.sys, g.id, hash)}">Refaire l'ouverture</a>` : ''}${errs.length ? `<a class="btn pri" href="${loopUrl({ ids: errs.map(p => `${g.id}:${p}`) }, gameUrl(g.id, undefined, back))}">${tr ? `Rejouer ${plural(errs.length, 'erreur')}` : errs.length > 1 ? `Rejouer tes ${errs.length} erreurs` : 'Rejouer ton erreur'}</a>` : `<button class="btn pri" data-k="0">${tr ? 'Coup par coup' : 'Revoir coup par coup'}</button>`}</div></div>`; };
    root.innerHTML = `<div id="anl" hidden></div><div class="trainer review" id="cbc">
      <div class="tboard">
        <div class="mstrip" id="strip" role="list" aria-label="Coups de la partie"><button class="mc" data-i="0" role="listitem">Départ</button>${A.R.map(r => `<button class="mc${NOTABLE.includes(r.k) ? ' c-' + r.k : ''}" data-i="${r.i + 1}" role="listitem">${r.i % 2 === 0 ? `<span class="n">${r.i / 2 + 1}.</span>` : ''}${esc(r.m.san)}${NOTABLE.includes(r.k) ? `<i>${CLASS[r.k][1]}</i>` : ''}</button>`).join('')}</div>
        <div class="bwrap"><div class="evbar${g.color === 'b' ? ' b' : ''}" aria-hidden="true"><b id="evb"></b></div><div id="board"></div></div>
      </div>
      <div class="tside"><div id="xp" hidden></div><div id="rv" class="rvside">
        <div class="coachb" id="coach" aria-live="polite"></div>
        ${advantageChart(mineWp, marks, lbl)}
        <div class="actions rvbar" id="rvbar"><button class="btn" data-to="prev" aria-label="Coup précédent">${icon('back')}</button><span id="mid"></span><button class="btn" data-to="next" aria-label="Coup suivant">${icon('chev')}</button></div>
      </div></div></div>`;
    const coach = $('#coach', root), movesEl = $('#strip', root), mid = $('#mid', root), evb = $('#evb', root), chart = root.querySelector<HTMLElement>('.chart.adv')!;
    board = new Board($('#board', root), { movable: () => XS?.active()?.movable() ?? null, onMove: m => XS?.active()?.onMove(m) });
    /** Explorateur depuis la position affichée : la suite de la partie, ou tes propres coups (le moteur donne la sienne). */
    const exploreOpts = () => ({ fen: A.F[i], orient: me, lines: [{ label: 'Suite de la partie', sans: A.M.slice(i, i + 10).map(m => m.san) }] });
    const draw = (animate = false) => {
      const r = i > 0 ? A.R[i - 1] : null, game = new Chess(A.F[i]);
      board!.set(game, me, r?.m ?? null, animate);
      const best = r && r.loss >= 5 ? ev[r.i].b : null;
      board!.overlay({
        arrows: best && best !== r!.m.from + r!.m.to + (r!.m.promotion || '') ? [{ from: best.slice(0, 2), to: best.slice(2, 4), cls: 'best' }] : [],
        badge: r && !['good', 'excellent', 'book'].includes(r.k) ? { sq: r.m.to, text: CLASS[r.k][1], cls: r.k, label: CLASS[r.k][0] } : null,
      });
      setAdvantageCursor(chart, i);
      movesEl.querySelectorAll('.mc').forEach(el => el.classList.toggle('cur', +(el as HTMLElement).dataset.i! === i));
      const cur = movesEl.querySelector<HTMLElement>('.mc.cur'); if (cur) movesEl.scrollTo({ left: cur.offsetLeft - movesEl.clientWidth / 2 + cur.offsetWidth / 2, behavior: 'smooth' });
      evb.style.height = `${Math.round(mineWp[i])}%`;
      // bouton du milieu : retrouver le bon coup sur ta faute, sinon aller au moment clé suivant
      const nextKey = A.key.find(k => k.i + 1 > i), retry = r && r.me === me && r.loss >= 10 && ev[r.i].b;
      mid.innerHTML = retry ? `<a class="btn pri" href="${loopUrl({ ids: [`${g.id}:${r!.i}`] }, gameUrl(g.id, r!.i + 1, back))}">Retrouver le bon coup</a>`
        : nextKey ? `<button class="btn" data-k="${nextKey.i + 1}">Moment clé suivant</button>` : '';
      mid.querySelector<HTMLButtonElement>('[data-k]')?.addEventListener('click', e => to(+(e.currentTarget as HTMLElement).dataset.k!));
      if (!r) { coach.innerHTML = '<p class="rvlab"><b>Départ</b></p><p class="rvtext">Avance avec les flèches, ou touche un point de la courbe.</p>'; return; }
      const mine = r.me === me, my = (w: number) => Math.round(me === 'w' ? w : 100 - w);
      // les chances (de ton point de vue) quand le coup change quelque chose, l'évaluation sinon
      const side = r.loss >= 5 ? `<span class="chg">${my(A.wpW[r.i])} %${icon('arrow')}<b class="${my(A.wpW[r.i + 1]) < my(A.wpW[r.i]) ? 'down' : 'up'}">${my(A.wpW[r.i + 1])} %</b></span>` : `<span class="ev">${evalText(ev[r.i + 1], me)}</span>`;
      coach.innerHTML = `<p class="rvlab">${label(r.k)}<b>${num(r.i)}${esc(r.m.san)}</b>${mine ? '' : '<span class="who">adversaire</span>'}${side}</p><p class="rvtext">${tight(esc(commentMove({ color: me, ev }, A, r, true)))}</p>`;
    };
    go = d => { const j = Math.max(0, Math.min(n, i + d)); if (j !== i) { i = j; draw(d === 1); } };
    const to = (j: number) => { i = Math.max(0, Math.min(n, j)); draw(); };
    $('#rvbar', root).addEventListener('click', e => { const t = (e.target as HTMLElement).closest<HTMLElement>('[data-to]')?.dataset.to; if (t) go(t === 'next' ? 1 : -1); });
    movesEl.addEventListener('click', e => { const j = (e.target as HTMLElement).closest<HTMLElement>('.mc')?.dataset.i; if (j) to(+j); });
    // sur la courbe, un appui près d'un point tombe sur ce moment
    bindChart(chart, j => to(snap(j)));
    XS = explorerSlot(board, () => $('#rv', root), () => $('#xp', root), exploreOpts, () => draw());
    // les deux onglets, dans la barre du haut : passer de l'un à l'autre garde le coup où l'on en est
    const anl = $('#anl', root), cbc = $('#cbc', root), seg = document.querySelector<HTMLElement>('#hright')!; anl.innerHTML = analysis();
    seg.innerHTML = `<span class="hseg" role="tablist">${[['a', 'Analyse'], ['c', 'Coup par coup']].map(([k, l]) => `<button role="tab" data-tab="${k}">${l}</button>`).join('')}</span>`;
    const tab = (k: string, j?: number) => { const moves = k === 'c'; anl.hidden = moves; cbc.hidden = !moves; XS!.available(moves);
      seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String((b as HTMLElement).dataset.tab === k)));
      here(gameUrl(g.id, moves ? j ?? i : undefined, back)); if (moves) to(j ?? i); };
    seg.onclick = e => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab; if (k) tab(k); };
    anl.addEventListener('click', e => { const k = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k; if (k) tab('c', +k); });
    bindChart(anl.querySelector<HTMLElement>('.chart.adv')!, j => tab('c', snap(j)));
    tab(start == null ? 'a' : 'c');
  }).catch(err => { if (!disposed) root.innerHTML = `<section class="empty"><p>${esc((err as Error).message)}</p><a class="btn" href="${back}">Retour</a></section>`; });
  document.addEventListener('keydown', onKey);
  return () => { disposed = true; XS?.destroy(); board?.destroy(); document.removeEventListener('keydown', onKey); };
}

/** Tes erreurs d'une partie, dans l'ordre où elles sont arrivées : ce que « Rejouer tes erreurs » enchaîne. */
export function myErrors(g: Game): number[] {
  if (!g.ev) return []; const A = reviewGame({ ...g, ev: g.ev });
  return A.R.filter(r => r.me === g.color && r.loss >= 10 && ['mistake', 'blunder', 'miss'].includes(r.k) && retryFault(g.id, r.i)).map(r => r.i);
}

/** Un coup de la partie comme exercice, même s'il n'est pas dans le stock des fautes. */
const retried = new WeakMap<object, Map<number, Fault | null>>();   // relire une partie coûte des dizaines de millisecondes : une fois par jeu d'évaluations
export function retryFault(id: string, ply: number): Fault | null {
  const g = store.games.find(x => x.id === id), ev = g?.ev; if (!ev) return retryOf(id, ply);
  const m = retried.get(ev) ?? new Map<number, Fault | null>(); retried.set(ev, m); if (!m.has(ply)) m.set(ply, retryOf(id, ply)); return m.get(ply)!;
}
function retryOf(id: string, ply: number): Fault | null {
  const g = store.games.find(x => x.id === id); const ev = g?.ev; if (!g || !ev?.[ply] || !ev[ply + 1]) return store.faults.find(f => f.id === `${id}:${ply}`) ?? null;   // sans évaluations sur l'appareil, la faute enregistrée suffit
  const A = reviewGame({ ...g, ev }), r = A.R[ply]; if (!r) return null;
  const raw = (x: typeof ev[number]) => ({ cp: x.c, mate: x.m, best: x.b, pv: x.p?.length ? x.p : [x.b].filter((u): u is string => !!u) });
  const m = tryMove(new Chess(A.F[ply]), uciToObj(r.m.from + r.m.to + (r.m.promotion || ''))); if (!m) return null;
  return buildFault(g, ply, A.F[ply], m, raw(ev[ply]), raw(ev[ply + 1]), r.wb, r.wa);
}
