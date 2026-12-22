/** Écrans de listes : Aujourd'hui, Répertoire (blocs → systèmes → lignes). */
import { isDue } from '../core/schedule';
import { recentDeviations, refBranch } from '../core/drill';
import type { Bloc, Branch, System } from '../core/types';
import { esc, plural, $, icon } from '../ui/dom';
import { miniBoard } from '../ui/board';
import { openingPlan, slipPlan } from './trunk';
import { bindPath, courseDock, devRow, pathBlock, setCourseView, shortName, unitFor } from './path';
import { chaptersOf, knownLines, ownLines } from '../core/path';
import { nomTitle, variantTitle } from '../core/names';
import { Chess } from '../core/chess';
import { BR, store } from './store';
import { lineUrl, startSession } from './session';
import { priorityFaults } from '../core/wood';
import { gameRow } from './games';
import { dayPage, playedDays } from './debrief';
import { arenaUrl, troubleOf } from './arena';
import { myWp } from '../core/stats';
import { courseHead, gamesOfSystem, mountTree, type CourseTab } from './course';

const DAY = 864e5;
const go = (label: string, pool: string[], back: string) => { location.hash = startSession(label, pool, back); };
/** « aujourd'hui », « hier », « il y a 3 jours » : en jours de calendrier, pas en tranches de 24 heures. */
const ago = (t: number) => { const a = new Date(t), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); const d = Math.round((b.getTime() - a.getTime()) / DAY); return d <= 0 ? "aujourd'hui" : d === 1 ? 'hier' : `il y a ${d} jours`; };
const chev = icon('chev', 'chev');

/**
 * L'accueil : ta dernière journée de parties (ou une plus ancienne, `j`), puis ce que tu peux faire ensuite : au plus trois lignes,
 * la ligne qu'une partie vient de jouer autrement, la prochaine à apprendre, et tes fautes.
 */
export function viewHome(root: HTMLElement, j = 0) {
  const tools = `<a class="hicon" href="#/reglages" aria-label="Réglages">${icon('sliders')}</a>`, rows: string[] = [];
  const row = (href: string, board: string, title: string, sub: string) => `<a class="rowi" href="${href}">${board}<span class="body"><b>${esc(title)}</b><small>${sub}</small></span>${chev}</a>`;
  const sl = slipPlan(), l = openingPlan().learn, fa = priorityFaults(store.faults, store.state.fault, 10);
  if (sl) rows.push(row('#/seance?rv=slips&r=%23%2F', sl.thumb, 'Rejouer ta ligne', `${esc(sl.name)} : ${esc(sl.played)} ${ago(sl.t)}, ton cours joue ${esc(sl.course)}`));
  // l'ouverture qui a le plus mal tourné ce jour-là, à rejouer contre les mêmes coups ; elle prend la place de la ligne à apprendre quand il y a déjà trois choses
  const tr = troubleOf(playedDays()[j] ?? []);
  if (tr) { const c = new Chess(); for (const m of tr.g.sans.slice(0, 16)) { try { c.move(m); } catch { break; } }
    rows.push(row(arenaUrl(tr.sys, tr.g.id, '#/'), miniBoard(c, tr.g.color), 'Refaire ton ouverture', `${esc(tr.name)}, sorti à ${tr.w} % contre ${esc(tr.g.opp)}`)); }
  if (l && !(sl && tr && fa.length)) rows.push(row(`#/seance?a=${l.sys}&r=%23%2F`, l.thumb, 'Apprendre une ligne', `${esc(l.name)}, ${l.done} sur ${l.total} apprises`));
  if (fa.length) rows.push(row('#/wood', miniBoard(new Chess(fa[0].fen), fa[0].side), `Reprendre ${plural(fa.length, 'faute')}`, 'Tirées de tes parties'));
  const next = rows.length ? `<section class="grp dy-next"><h2>Ensuite</h2><div class="surf card list">${rows.join('')}</div></section>` : '';
  if (!playedDays().length) { root.innerHTML = `<header class="pagehead dy-h"><h1>Tes parties</h1><span class="dy-t">${tools}</span></header><section class="empty"><p>Tes parties apparaîtront ici juste après les avoir jouées sur Chess.com.</p></section>${next}`; return; }
  dayPage(root, j, next, tools);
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
