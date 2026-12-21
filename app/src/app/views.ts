/** Écrans de listes : Aujourd'hui, Répertoire (blocs → systèmes → lignes). */
import { isDue } from '../core/schedule';
import { recentDeviations, refBranch } from '../core/drill';
import type { Bloc, Branch, System } from '../core/types';
import { esc, plural, $, icon } from '../ui/dom';
import { miniBoard } from '../ui/board';
import { endDue, endFen, endgameGames, material } from './endgame';
import { openingPlan, slipPlan } from './trunk';
import { bindPath, courseBoard, courseDock, devRow, familyColor, nextUp, pathBlock, runUp, setCourseView, shortName, unitFor } from './path';
import { chaptersOf, knownLines, ownLines } from '../core/path';
import { nomTitle, variantTitle } from '../core/names';
import { Chess, tryMove, uciToObj } from '../core/chess';
import { BR, REP, markPlan, planDone, store, trainingDays } from './store';
import { streak, trainedToday } from '../core/streak';
import { lineUrl, startSession } from './session';
import { priorityFaults } from '../core/wood';
import { gameRow, gameUrl } from './games';
import { startCycle } from './wood';
import { currentWeek, stepDone } from './week';
import { convertList } from './convert';
import { keyMoment, myWp } from '../core/stats';
import { courseHead, gamesOfSystem, mountTree, type CourseTab } from './course';

const DAY = 864e5;
const go = (label: string, pool: string[], back: string) => { location.hash = startSession(label, pool, back); };
/** « aujourd'hui », « hier », « il y a 3 jours » : en jours de calendrier, pas en tranches de 24 heures. */
const ago = (t: number) => { const a = new Date(t), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); const d = Math.round((b.getTime() - a.getTime()) / DAY); return d <= 0 ? "aujourd'hui" : d === 1 ? 'hier' : `il y a ${d} jours`; };
const chev = icon('chev', 'chev');
/** Position après les `n` premiers demi-coups d'une partie. */
function positionAt(sans: string[], n: number): Chess { const g = new Chess(); for (let i = 0; i < n; i++) if (!tryMove(g, sans[i])) break; return g; }

/** Les thèmes de faute, dits simplement. */
const PLAIN_THEME: Record<string, string> = { 'Coup calme': 'un bon coup tranquille manqué', 'Pièce en prise oubliée': 'une pièce en prise oubliée', 'Pièce déposée en prise': 'une pièce donnée', 'Pièce mise en prise': 'une pièce laissée en prise',
  'Pièce à prendre': 'une pièce à prendre', 'Capture gagnante ratée': 'une prise gagnante manquée', 'Échec gagnant raté': 'un échec gagnant manqué', 'Échec adverse ignoré': 'un échec adverse oublié',
  'Pion perdu': 'un pion perdu', 'Menace ignorée': 'une menace ignorée', 'Mat adverse ignoré': 'un mat oublié', 'Mat raté': 'un mat manqué', 'Tactique ratée': 'une tactique manquée', 'Mauvaise reprise': 'une mauvaise reprise' };
/** Les étapes du plan du jour, tirées de tes parties et de ton répertoire : tactique, lignes, un coup à retrouver. */
function dailyPlan() {
  const done = planDone(), steps: { key: string; kick?: string; cta?: string; thumb: string; title: string; sub: string; min: number; done: boolean; go: () => void }[] = [];
  const faults = priorityFaults(store.faults, store.state.fault, 5);
  if (faults.length) { const th: Record<string, number> = {}; for (const f of faults) th[f.theme] = (th[f.theme] || 0) + 1; const top = Object.entries(th).sort((x, y) => y[1] - x[1])[0][0];
    steps.push({ key: 'tac', kick: 'Tes fautes', thumb: miniBoard(new Chess(faults[0].fen), faults[0].side), title: `${plural(faults.length, 'position')} à résoudre`, sub: `Tirées de tes fautes : ${PLAIN_THEME[top] ?? top.toLowerCase()}`, min: Math.max(1, Math.round(faults.length * 0.6)), done: done.includes('tac'),
      go: () => startCycle('Séance du jour', faults, '#/', true) }); }
  const g = store.games.filter(x => x.st && x.wp).sort((x, y) => y.t - x.t)[0], k = g ? keyMoment(g) : null;
  if (g && k) steps.push({ key: 'review', kick: 'Ta dernière partie', thumb: miniBoard(positionAt(g.sans, k.ply), g.color), title: 'Un coup à retrouver', sub: `${Math.floor(k.ply / 2) + 1}${k.ply % 2 ? '…' : '.'}${k.san} ${ago(g.t * 1000)}, contre ${g.opp}`, min: 2, done: done.includes('review'),
    go: () => { markPlan('review'); location.hash = gameUrl(g.id, k.ply + 1, '#/'); } });
  return steps;
}

/**
 * Aujourd'hui = « Pour toi » : une pile de cartes plein écran, une chose à faire par carte, la plus utile d'abord.
 * Pas d'étiquette « recommandé » : c'est l'ordre qui recommande. On glisse vers le haut pour la suivante.
 */
export function viewHome(root: HTMLElement) {
  const up = nextUp(), steps = dailyPlan(), todo = steps.filter(s => !s.done), did = steps.filter(s => s.done);
  const days = trainingDays(), n = streak(days);
  type Card = { kick: string; fam?: string; title: string; why: string; extra?: string; board: string; cta: string; go: () => void };
  const cards: Card[] = [], stepOf = (k: string) => todo.find(x => x.key === k);
  // 1. les ouvertures, comme sur les vraies apps de révision : d'abord ce qui est à revoir, ensuite la ligne suivante
  { const op = openingPlan(), l = op.learn;
    // tes parties révisent tes lignes : l'accueil ne montre plus de pile à revoir, seulement le coup du cours que ta dernière partie a joué autrement
    const sl = slipPlan();
    if (sl) cards.push({ kick: 'Ouvertures · vu dans tes parties', title: sl.name, why: `${sl.opp ? `Contre ${esc(sl.opp)} ${ago(sl.t)}` : ago(sl.t)[0].toUpperCase() + ago(sl.t).slice(1)}, tu as joué ${esc(sl.played)}. Ton cours joue ${esc(sl.course)}.`, board: sl.thumb, cta: 'Rejouer la ligne', go: () => { location.hash = '#/seance?rv=slips&r=%23%2F'; } });
    if (l) cards.push({ kick: 'Ouvertures · à apprendre', title: l.name, why: esc(l.sub), extra: `<span class="fprog"><span class="obar" aria-hidden="true"><i style="--w:${Math.round(100 * l.done / Math.max(1, l.total))}%"></i></span>${l.done} sur ${l.total} lignes apprises</span>`, board: l.thumb, cta: 'Apprendre', go: () => { location.hash = `#/seance?a=${l.sys}&r=%23%2F`; } }); }
  // 2. ta dernière partie, une seule carte : la finale perdue, sinon la ligne que tu as quittée, sinon un coup à retrouver
  { const eg = endgameGames(1)[0], rev = stepOf('review');
    if (eg && eg.res !== 'W' && Date.now() / 1000 - eg.t < 3 * 86400) { const c = new Chess(endFen(eg));
      cards.push({ kick: 'Ta dernière partie', title: material(c.fen(), eg.color), why: `${eg.res === 'L' ? 'Finale perdue' : 'Finale nulle'} contre ${esc(eg.opp)}. La table dit où ça s'est joué.`, board: miniBoard(c, eg.color), cta: 'Voir ma finale', go: () => { location.hash = `#/finale/${encodeURIComponent(eg.id)}`; } }); }
    else if (up?.line && BR[up.line]) { const { br, bloc } = BR[up.line], g = new Chess(), stop = br.marks ? Math.max(...Object.keys(br.marks).map(Number)) + 1 : Math.min(br.moves.length, 10);
      for (const m of br.moves.slice(0, stop)) if (!tryMove(g, uciToObj(m.uci))) break;
      cards.push({ kick: 'Ta dernière partie', fam: familyColor(up.u.bloc.id), title: variantTitle(br).title, why: up.why, board: miniBoard(g, bloc.side), cta: up.label, go: () => runUp(up) }); }
    else if (rev) cards.push({ kick: 'Ta dernière partie', title: rev.title, why: rev.sub, board: rev.thumb, cta: rev.cta ?? `Commencer · ${rev.min} min`, go: rev.go }); }
  // 3. tes fautes, une seule carte : le thème de la semaine tant qu'il en reste, sinon les positions du jour
  { const w = currentWeek(), nx = w.steps.find(x => !stepDone(w, x)), tac = stepOf('tac');
    if (nx) { const sysId = nx.id === 'open' ? (/o=([^,&]+)/.exec(nx.href)?.[1] ?? null) : null, fb = sysId ? REP.blocs.find(b => b.systemes.some(x => x.id === sysId)) : null;
      const cv = nx.id === 'conv' ? convertList()[0] : null, ft = store.faults.find(f => (nx.label === 'Pièces en prise' ? /en prise/.test(f.theme) : true));
      const brd = fb && sysId ? courseBoard(unitFor(fb, fb.systemes.find(x => x.id === sysId)!)).replace('mini cthumb', 'mini') : cv ? miniBoard(new Chess(cv.fen), cv.g.color) : ft ? miniBoard(new Chess(ft.fen), ft.side) : '';
      cards.push({ kick: 'Tes fautes', title: nx.title, why: esc(nx.sub), board: brd, cta: 'Commencer', go: () => { location.hash = nx.href; } }); }
    else if (tac) cards.push({ kick: 'Tes fautes', title: tac.title, why: tac.sub, board: tac.thumb, cta: tac.cta ?? `Commencer · ${tac.min} min`, go: tac.go }); }
  // 4. les finales, seulement s'il y en a à revoir
  { const due = endDue(); if (due) cards.push({ kick: 'Finales', title: due.title, why: `${plural(due.n, 'position')} à revoir.`, board: miniBoard(new Chess(due.fen), due.side), cta: 'Revoir', go: () => { location.hash = due.href; } }); }
  // les autres cours ne sont plus poussés ici : ils sont dans l'onglet Ouvertures, rangés par ouverture
  const head = `<header class="hello fhead"><h1>Pour toi</h1>
      <div class="hello-r">${n ? `<span class="pill${trainedToday(days) ? '' : ' off'}" title="${trainedToday(days) ? 'Série d\'entraînement en cours' : 'Entraîne-toi aujourd\'hui pour garder ta série'}">${n > 1 ? `${n} jours` : '1 jour'}</span>` : ''}<a class="iconbtn" href="#/reglages" aria-label="Réglages">${icon('sliders')}</a></div></header>`;
  if (!cards.length) {
    root.innerHTML = `${head}<section class="surf today now"><div class="today-text"><h2>${did.length ? 'Séance terminée' : 'Tout est à jour'}</h2><p>${did.length ? 'Reviens demain, ou avance dans un cours.' : 'Rien à revoir aujourd\'hui.'}</p></div><a class="btn pri block" href="#/rep">Voir mes cours</a></section>`;
    return;
  }
  root.innerHTML = `${head}
    <div class="feed" id="feed">${cards.map((c, i) => `<section class="fcard" style="${c.fam ? `--fam:${c.fam}` : ''}" aria-label="${esc(c.title)}">
      <p class="fkick"><i class="famdot" aria-hidden="true"></i>${esc(c.kick)}</p>
      <div class="fboard">${c.board}</div>
      <div class="ftext"><h2>${esc(c.title)}</h2><p>${c.why}</p>${c.extra ?? ''}</div>
      <button class="btn pri block" data-card="${i}">${esc(c.cta)}</button>
      ${i < cards.length - 1 ? `<button class="fnext" data-next="${i + 1}" aria-label="Carte suivante">${icon('chev')}</button>` : ''}</section>`).join('')}</div>
    ${cards.length > 1 ? `<div class="fdots" aria-hidden="true">${cards.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}`;
  const feed = $('#feed', root), dots = [...root.querySelectorAll<HTMLElement>('.fdots i')];
  feed.addEventListener('click', e => { const t = e.target as HTMLElement, c = t.closest<HTMLElement>('[data-card]'), nx = t.closest<HTMLElement>('[data-next]');
    if (c) cards[+c.dataset.card!].go(); else if (nx) feed.children[+nx.dataset.next!].scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  feed.addEventListener('scroll', () => { const k = Math.round(feed.scrollTop / Math.max(1, feed.clientHeight)); dots.forEach((d, i) => d.classList.toggle('on', i === k)); }, { passive: true });
}
/** Tes parties jouées dans un système (d'après la ligne du répertoire suivie le plus longtemps), les plus récentes d'abord. */
/** Ce que tes parties disent de cette ouverture : score, et ce que tu fais de la sortie d'ouverture. */
function inYourGames(sys: System): string {
  const games = gamesOfSystem(sys), an = games.filter(g => g.st && myWp(g)); if (!games.length) return '';
  const score = Math.round(100 * games.reduce((a, g) => a + (g.res === 'W' ? 1 : g.res === 'D' ? 0.5 : 0), 0) / games.length);
  const at = (g: typeof an[number], ply: number) => { const w = myWp(g)!; return w[Math.min(ply, w.length - 1)]; };
  const avg = (ply: number) => Math.round(an.reduce((a, g) => a + at(g, ply), 0) / an.length);
  const drop = an.length ? avg(40) - avg(20) : 0;
  return `<p class="pnote">Dans tes parties : ${plural(games.length, 'jouée', 'jouées')}, ${score} % des points.${an.length >= 3 ? ` ${drop <= -5 ? `Tu perds en moyenne ${-drop} points de chances entre les coups 10 et 20 : c'est le plan du milieu de jeu qui te coûte, pas la théorie.` : drop >= 5 ? `Tu gagnes en moyenne ${drop} points de chances entre les coups 10 et 20.` : 'Tes chances restent stables entre les coups 10 et 20.'}` : ''}</p>`;
}
/** Page d'une ouverture : où tu en es (une seule mesure), ce qu'il faut corriger, tes lignes, puis les liens vers ses fautes et ses plans. */
export function viewSystem(root: HTMLElement, bloc: Bloc, sys: System, tab: CourseTab = 'chemin', base?: string) {
  const back = base ?? `#/rep/${bloc.id}/${sys.id}`, played = gamesOfSystem(sys);
  const u = unitFor(bloc, sys), known = knownLines(u, store.state.br);
  const own = ownLines(sys);
  const devs = recentDeviations(store.games, store.state.fixed, BR, Date.now(), 60, 10).filter(g => BR[refBranch(g, BR)!]?.sys.id === sys.id).slice(0, 3);
  const gids = new Set(played.map(g => g.id)), nFaults = store.faults.filter(f => gids.has(f.game)).length;
  // un cours : les lignes sous le nom de leur chapitre (une case du chemin), avec leur rôle ; sinon une seule liste
  const chapters = chaptersOf(own.filter(b => !b.type)), rest = own.filter(b => b.type);
  const groups: { name: string; lines: Branch[] }[] = chapters ? [...chapters, ...(rest.length ? [{ name: 'Tirées de tes parties', lines: rest }] : [])] : [{ name: '', lines: own }];
  // une ligne par variante : son nom en mots, et une coche quand elle est sue. Le reste (coups, fréquence, type) se voit en l'ouvrant.
  // un groupe porte le nom officiel que partagent ses variantes ; chaque ligne dit alors seulement ce que fait l'adversaire
  const commonNom = (ls: Branch[]) => { const c = new Map<string, number>(); for (const b of ls) if (b.nom) c.set(b.nom, (c.get(b.nom) ?? 0) + 1); const best = [...c].sort((x, y) => y[1] - x[1])[0]; return best && best[1] * 2 >= ls.length ? best[0] : ''; };
  const row = (br: Branch, common = '') => { const st = store.state.br[br.id], known = !!st?.clean && st.clean >= 1, due = known && isDue(st!), v = variantTitle(br), same = !!common && br.nom === common;
    return `<a class="rowi vrow" href="${lineUrl(br.id, 'explore')}"><span class="body"><b>${esc(same ? v.sub || v.title : v.title)}</b>${!same && v.sub ? `<small>${esc(v.sub)}</small>` : ''}${due ? '<small class="due">à revoir</small>' : ''}</span>${known && !due ? `<span class="vok">${icon('check')}</span>` : ''}${chev}</a>`; };
  const plusIds = own.filter(b => b.plus).map(b => b.id), plusLeft = plusIds.filter(id => !store.state.br[id]?.clean);
  const head = courseHead(sys, back, tab);
  if (tab === 'arbre') { root.innerHTML = head + '<div id="ctree"></div>'; mountTree($('#ctree', root), bloc, sys, own.filter(b => !b.type)); return; }
  root.innerHTML = `${head}
    ${pathBlock(u)}${courseDock(u)}
    ${devs.length ? `<section class="grp fix"><h2>À corriger : quittée en partie</h2><div class="surf card list">${devs.map(g => devRow(g)).join('')}</div></section>` : ''}
    ${plusIds.length ? (u.promoted ? `<button class="surf card lk1" id="bPlus"><b>Pour aller plus loin</b><span class="dim">${plusLeft.length ? plural(plusLeft.length, 'variante rare', 'variantes rares') : 'tout est su'}</span>${chev}</button>` : `<p class="pnote plusnote">Pour aller plus loin : ${plural(plusIds.length, 'variante rare', 'variantes rares')}, après la dame.</p>`) : ''}
    <details class="others allv morec"><summary>Plus : toutes les variantes, tes fautes, tes parties</summary>
    ${nFaults ? `<a class="surf card lk1" href="#/wood?o=${sys.id}&r=${encodeURIComponent(back)}"><b>Tes fautes dans cette ouverture</b><span class="dim">${nFaults}</span>${chev}</a>` : ''}
    <h3 class="chap">Toutes les variantes</h3>${groups.map(g => { const cn = commonNom(g.lines); return `${g.name ? `<h3 class="chap">${esc(cn ? nomTitle(cn) : g.name.split(' : ')[0])}</h3>` : ''}<div class="surf card list">${g.lines.map(b => row(b, cn)).join('')}</div>`; }).join('')}
      <button class="quiet" id="bDrill">Rejouer les ${own.length} variantes à la suite</button>
    ${played.length ? `<section class="grp"><h2>Tes dernières parties dans cette ouverture</h2>${inYourGames(sys)}<div class="surf card list">${played.slice(0, 5).map(g => gameRow(g, back)).join('')}</div></section>` : ''}</details>`;
  $('#bDrill', root).addEventListener('click', () => go(sys.titre, own.map(b => b.id), back));
  root.querySelector('#bPlus')?.addEventListener('click', () => go(`${shortName(sys.titre)} : pour aller plus loin`, plusLeft.length ? plusLeft : plusIds, back));
  bindPath(root, u);

}

setCourseView(viewSystem);
