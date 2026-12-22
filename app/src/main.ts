/** Point d'entrée : coquille de l'app et navigation par adresse (#/…), pour que le bouton retour du téléphone fonctionne. */
import '@fontsource-variable/onest';
import { famTitle, familySystems, slipReel, viewOpeningHome, viewOpeningList, viewOpeningPage } from './app/openings';
import { getLastOpening, mountTrunkSession, viewLine, viewOpening } from './app/trunk';
import { mountConvert } from './app/convert';
import { mountArena } from './app/arena';
import { mountFilm } from './app/film';
import './styles.css';
import { $, esc, icon } from './ui/dom';
import { setSound, setSoundSet } from './ui/sound';
import { BR, REP, loadStore, store, woodCur } from './app/store';
import { viewHome } from './app/views';
import { viewSettings } from './app/settings';
import { mountExercise, viewWood } from './app/wood';
import { mountCalm } from './app/calm';
import { mountAtoi } from './app/atoi';
import { endSession } from './app/session';
import { sync } from './app/api';
import { DEBRIEF, refreshGames } from './app/quick';
import { viewDebrief, viewReel } from './app/debrief';
import { applyLook, restoreLook } from './app/theme';
import { errorsOf, gameUrl, mountReview, retryFault, reviewTitle, viewGames, viewProfile } from './app/games';
import { LESSONS, endDue, endgameStart, lessonDrill, mountDrill, turnDrill, viewCourse, viewEndgame, viewEndgames } from './app/endgame';
import { gameStructure } from './core/structures';
import { isCalm } from './core/calm';
import { mountFreeExplorer, mountTool, setTool } from './app/explorer';
import { courseNow, viewLessonEnd } from './app/path';

restoreLook();
/** Quatre onglets : mes parties, mes ouvertures, m'exercer (fautes et finales), où j'en suis. */
const TABS = [['#/', 'Parties', 'home'], ['#/rep', 'Ouvertures', 'book'], ['#/wood', 'Exercices', 'target'], ['#/progres', 'Progrès', 'chart']] as const;
const TRAIN = '#/rep', WOOD = '#/wood', FIN = WOOD, PROG = '#/progres';
document.getElementById('app')!.innerHTML = `
  <header class="top" id="top" hidden><a class="back" id="back" aria-label="Retour">${icon('back')}</a><div class="htitle"><b id="title"></b><small id="subtitle"></small></div><span class="hright" id="hright"></span><button class="xtool" id="xtool" type="button" hidden>${icon('branch')}<span>Explorer</span></button></header>
  <main id="view" tabindex="-1"></main>
  <nav class="tabs surf" id="tabs" aria-label="Sections">${TABS.map(([h, l, i]) => `<a href="${h}">${icon(i)}<span>${l}</span></a>`).join('')}</nav>`;
const view = $('#view'), back = $<HTMLAnchorElement>('#back');
// Toucher l'onglet où l'on est déjà : retour en haut de la page (sur une sous-page, le lien ramène déjà à la page de l'onglet).
$('#tabs').addEventListener('click', e => { const a = (e.target as HTMLElement).closest('a'); if (!a) return; const h = a.getAttribute('href')!;
  if (h === (location.hash || '#/') || (h === '#/' && location.hash === '')) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
mountTool($<HTMLButtonElement>('#xtool'));
let cleanup: (() => void) | null = null;
/** D'où l'on a ouvert une ouverture (la liste, Pour toi ou Progrès) : c'est là que ramène son bouton retour. */
let oFrom = '#/rep', prevSeg = 'rep';

/**
 * Barre du haut (seulement sur les écrans où l'on revient en arrière) et onglet actif. `right` : contenu à droite du titre.
 * `kind` : « board » pour un écran avec échiquier (mise en page large, onglets toujours là pour changer d'endroit),
 * « session » pour un exercice ou un drill en cours (plein écran, une croix pour quitter, comme une leçon Duolingo).
 */
function shell(title: string, sub: string, backHref: string | null, tab: string | null, right = '', kind: 'page' | 'board' | 'review' | 'session' = 'page') {
  $('#title').textContent = title; $('#subtitle').textContent = sub; document.title = title === 'Chess Drill' ? title : `${title} · Chess Drill`;
  $('#top').hidden = !backHref; if (backHref) back.href = backHref; $('#hright').innerHTML = right; setTool('hidden');
  const quit = kind === 'session'; back.innerHTML = icon(quit ? 'close' : 'back'); back.setAttribute('aria-label', quit ? 'Quitter' : 'Retour'); back.classList.toggle('quit', quit);
  // revue et sessions : sur téléphone, tout tient dans l'écran (pas d'onglets en bas, la barre de navigation de l'écran les remplace)
  const fit = quit || kind === 'review';
  $('#tabs').hidden = !tab || quit; document.body.classList.toggle('focus', kind !== 'page'); document.body.classList.toggle('withtabs', !quit && !!tab); document.body.classList.toggle('fit', fit);
  document.querySelectorAll<HTMLAnchorElement>('#tabs a').forEach(a => { if (a.getAttribute('href') === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  // un point sur l'onglet Exercices quand une faute ou une leçon est à revoir
  try { document.querySelector('#tabs a[href="#/wood"]')?.classList.toggle('dot', !!endDue()); } catch { /* état pas encore chargé */ }
}
/** Retour : la page d'où l'on vient quand elle est passée dans l'adresse (`r`), sinon `dflt`. */
const backOf = (q: URLSearchParams, dflt: string) => { const r = q.get('r'); return r && r.startsWith('#/') ? r : dflt; };
/** La liste des plans d'où l'on vient (avec son retour vers la variante en cours), pour y revenir depuis un plan. */
/** Profondeur d'une page dans l'onglet Ouvertures : la page glisse vers la gauche quand on avance, vers la droite quand on revient. */
const DEPTH: Record<string, number> = { rep: 0, o: 1, accrocs: 2, partie: 2, l: 2, plan: 2, plans: 2, lecon: 2 };
let lastDepth = -1;
function slide() {
  const k = location.hash.slice(2).split(/[/?]/)[0], d = DEPTH[k];
  view.classList.remove('go-in', 'go-out');
  if (d != null && lastDepth >= 0 && d !== lastDepth) { void view.offsetWidth; view.classList.add(d > lastDepth ? 'go-in' : 'go-out'); }
  lastDepth = d ?? -1;
}
function route() {
  cleanup?.(); cleanup = null; slide();
  try { routeTo(); } finally { prevSeg = location.hash.slice(2).split(/[/?]/)[0]; }
}
function routeTo() {
  const [path, query = ''] = location.hash.slice(1).split('?'), p = path.split('/').filter(Boolean), q = new URLSearchParams(query);
  if (p[0] === 'l' && BR[p[1]]) {
    // voir une ligne : on la feuillette ; pour la jouer, c'est l'entraînement (les anciens liens « drill » y mènent aussi)
    const { br, sys } = BR[p[1]], back = backOf(q, `#/o/${sys.id}`);
    if (p[2] === 'drill') { location.replace(`#/seance?l=${br.id}`); return; }
    shell(famTitle(sys.titre), 'Voir la ligne', back, null, '', 'session');   // le nom de la ligne, c'est le coach qui le dit
    cleanup = viewLine(view, br.id, back, +(q.get('k') ?? 0) || 0);
  } else if (p[0] === 'partie' && p[1] && p[2] === 'refaire') {
    const id = decodeURIComponent(p[1]), ply = +p[3], f = retryFault(id, ply), r = q.get('r') ?? undefined;
    // `s` : tes erreurs de la partie à la suite, puis retour à son analyse
    const L = q.has('s') ? errorsOf(id) : [], k = L.indexOf(ply), backTo = gameUrl(id, k >= 0 ? undefined : ply + 1, r);
    const next = k >= 0 && k + 1 < L.length ? `#/partie/${encodeURIComponent(id)}/refaire/${L[k + 1]}?${q}` : undefined;
    if (!f) { location.replace(backTo); return; }
    endSession(); shell('Le bon coup', '', backTo, null, '', 'session');
    cleanup = mountExercise(view, (title, sub, clock) => {
      $('#title').textContent = title; $('#subtitle').textContent = sub;
      $('#hright').innerHTML = clock ? `<span class="pill clock surf">${icon('clock')}${esc(clock)}</span>` : '';
    }, { fault: f, back: backTo, next, label: k >= 0 && L.length > 1 ? `Erreur ${k + 1} sur ${L.length}` : undefined });
  } else if (p[0] === 'partie' && p[1]) {
    endSession(); const id = decodeURIComponent(p[1]), r = q.get('r'), backTo = r && r.startsWith('#/') ? r : PROG, [t, sub] = reviewTitle(id);
    shell(t, sub, backTo, PROG, '', 'review'); cleanup = mountReview(view, id, q.has('i') ? +q.get('i')! : null, backTo);
  } else if (p[0] === 'film' && p[1]) {
    const id = decodeURIComponent(p[1]), backTo = backOf(q, '#/'), [t] = reviewTitle(id); endSession(); shell(t, '', backTo, null, '', 'session'); cleanup = mountFilm(view, id, backTo);
  } else if (p[0] === 'debrief') {
    const j = Math.max(0, Math.floor(+(q.get('j') ?? 0)) || 0); endSession(); shell('Débrief', '', j ? `#/?j=${j}` : '#/', '#/');
    cleanup = viewDebrief(view, j, q.get('g'), (i, n) => { $('#hright').innerHTML = `<span class="dbn">${i} sur ${n}</span>`; });
  } else if (p[0] === 'conclure') {
    const id = q.get('g'), backTo = backOf(q, '#/'); if (!id) { location.replace('#/progres'); return; }
    endSession(); shell('Finis-la', `Contre ${store.games.find(g => g.id === id)?.opp ?? ''}`, backTo, PROG, '', 'session'); cleanup = mountConvert(view, id, backTo);
  } else if (p[0] === 'arena' && p[1]) {
    // l'adresse peut nommer une vraie partie (`g`) : l'adversaire en rejoue les coups
    endSession(); const backTo = backOf(q, `#/o/${p[1]}`);
    shell('Jouer', '', backTo, TRAIN, '', 'session');
    cleanup = mountArena(view, p[1], store.games.find(x => x.id === q.get('g')) ?? null, backTo, (t, sub) => { $('#title').textContent = t; $('#subtitle').textContent = sub; });
  } else if (p[0] === 'afaute' && p[1]) {
    const f = store.faults.find(x => x.id === decodeURIComponent(p[1])), sysId = f?.game.split(':')[1], backTo = sysId ? `#/o/${sysId}` : WOOD;
    if (!f) { location.replace(WOOD); return; }
    endSession(); shell('Le bon coup', '', backTo, null, '', 'session');
    cleanup = mountExercise(view, (title, sub, clock) => {
      $('#title').textContent = title; $('#subtitle').textContent = sub;
      $('#hright').innerHTML = clock ? `<span class="pill clock surf">${icon('clock')}${esc(clock)}</span>` : '';
    }, { fault: f, back: backTo });
  } else if (p[0] === 'plan' || p[0] === 'plans' || p[0] === 'structure' || p[0] === 'structures') {
    location.replace('#/rep'); return;   // les anciens plans vivent maintenant dans les cours, au chapitre « Le milieu de jeu »
  } else if (p[0] === 'calme') {
    const backTo = backOf(q, WOOD); endSession(); shell('À lui de jouer', '', backTo, null, '', 'session');
    cleanup = mountCalm(view, backTo, (sub, count) => { $('#subtitle').textContent = sub; $('#hright').innerHTML = count ? `<span class="dbn">${count}</span>` : ''; });
  } else if (p[0] === 'atoi') {
    const o = q.get('o'), backTo = backOf(q, TRAIN); endSession(); shell('À toi de jouer', '', backTo, null, '', 'session');
    cleanup = mountAtoi(view, o, backTo, (sub, count) => { $('#subtitle').textContent = sub; $('#hright').innerHTML = count ? `<span class="dbn">${count}</span>` : ''; });
  } else if (p[0] === 'accrocs' && q.get('o')) {
    const o = q.get('o')!, fam = familySystems(o); if (!fam.length) { location.replace(TRAIN); return; }
    endSession(); shell(famTitle(fam[0].titre), '', `#/o/${o}`, TRAIN);
    cleanup = viewReel(view, slipReel(o), q.get('g'), id => `#/accrocs?o=${o}&g=${encodeURIComponent(id)}`, (i, n) => { $('#hright').innerHTML = `<span class="dbn">${i} sur ${n}</span>`; });
  } else if (p[0] === 'wood' && p[1] === 'go') {
    endSession(); shell('Fautes à rejouer', '', woodCur()?.back ?? '#/wood', null, '', 'session');
    cleanup = mountExercise(view, (title, sub, clock) => {
      $('#title').textContent = title; $('#subtitle').textContent = sub;
      $('#hright').innerHTML = clock ? `<span class="pill clock surf">${icon('clock')}${esc(clock)}</span>` : '';
    });
  } else {
    if (p[0] !== 'plans') endSession();   // les plans se consultent entre deux variantes sans quitter le cours
    const bloc = p[0] === 'rep' ? REP.blocs.find(b => b.id === p[1]) : undefined, sys = bloc?.systemes.find(s => s.id === p[2]);
    // une seule page par cours : #/cours, qui montre le cours choisi ; l'onglet Ouvertures, lui, montre la liste
    // une seule page par ouverture : #/o/<cours> (les anciennes adresses y mènent)
    const vOf = (v: string | null) => (v === 'parties' || v === 'lignes' ? `?v=${v}` : '');
    if (bloc && sys) { location.replace(`#/o/${sys.id}${vOf(q.get('v'))}`); return; }
    else if (p[0] === 'cours') { const o = q.get('o') ?? courseNow()?.id; location.replace(o ? `#/o/${o}${vOf(q.get('v'))}` : '#/rep'); return; }
    else if ((p[0] === 'rep' && (p[1] === 'sorties' || p[1] === 'choisir')) || p[0] === 'entrainer') { location.replace('#/rep'); return; }
    else if (p[0] === 'o' && p[1]) { const so = REP.blocs.flatMap(b => b.systemes).find(x => x.id === p[1]), v = q.get('v');
      if (prevSeg === '' || prevSeg === 'progres' || prevSeg === 'rep') oFrom = prevSeg === 'rep' ? '#/rep' : `#/${prevSeg}`;
      // « Mes parties » est une sous-page du cours : la flèche y ramène
      if (v === 'parties') { shell(so ? famTitle(so.titre) : 'Ouverture', 'Mes parties', `#/o/${p[1]}`, TRAIN); cleanup = viewOpeningPage(view, p[1], 'parties') || null; }
      else { const fam = familySystems(p[1]); if (!fam.length) { location.replace('#/rep'); return; }
        // la page d'une ouverture montre tes parties d'abord ; ses lignes et la liste de tes parties sont des sous-pages
        if (v === 'lignes') { shell(famTitle(fam[0].titre), 'Tes lignes', `#/o/${fam[0].id}`, TRAIN); viewOpening(view, fam); }
        else { shell(famTitle(fam[0].titre), '', oFrom, TRAIN); viewOpeningHome(view, fam[0].id); } } }
    else if (p[0] === 'seance') {
      // apprendre la ligne suivante d'une ouverture (a), réviser (rv : une ouverture ou « all »), ou jouer une ligne choisie (c, l)
      const only = q.get('c') || undefined, line = q.get('l') || undefined, review = q.get('rv') || undefined, learn = q.get('a') || q.get('o') || undefined;
      const home = only || line || learn ? undefined : review ? '#/rep' : undefined, from = q.get('r') ? backOf(q, '#/rep') : home;
      shell('Ouvertures', '', from ?? '#/rep', null, '', 'session');
      cleanup = mountTrunkSession(view, (t, sub) => { $('#title').textContent = t; $('#subtitle').textContent = sub; document.title = `${t} · Chess Drill`; }, { only, line: line && BR[line] ? line : undefined, review, learn, variant: q.get('v') != null ? Number(q.get('v')) : undefined, back: from });
      // sans retour imposé, la croix ramène à la page de l'ouverture travaillée : la séance vient de la choisir
      if (!from) { const b = document.getElementById('back') as HTMLAnchorElement | null, f = getLastOpening(); if (b && f) b.href = `#/o/${f}`; } }
    else if (p[0] === 't' && p[1]) { location.replace(`#/o/${p[1]}`); return; }
    else if (p[0] === 'rep' && p[1] === 'chercher') { shell('Chercher en jouant les coups', 'Tes lignes qui passent par la position', '#/rep', TRAIN, '', 'board'); cleanup = mountFreeExplorer(view, '#/rep', true, undefined, 'w', (q.get('m') ?? '').split(',').filter(Boolean).map(decodeURIComponent)); }
    else if (p[0] === 'rep') { shell('Ouvertures', '', null, TRAIN); viewOpeningList(view); view.insertAdjacentHTML('afterbegin', `<header class="pagehead pickhead"><h1>Ouvertures</h1><a class="hicon" href="#/rep/chercher" aria-label="Chercher une position en jouant les coups">${icon('search')}</a></header>`); }
    else if (p[0] === 'ouvertures') { location.replace(TRAIN); return; }
    else if (p[0] === 'finales' && p[1] && LESSONS.some(l => l.id === p[1])) { const l = LESSONS.find(x => x.id === p[1])!;
      if (p[2]) { const d = lessonDrill(l, +p[2] || 1); shell(l.titre, `${l.goal === 'w' ? 'À toi de gagner' : 'À toi de tenir la nulle'} · ${d.step}`, '#/finales', FIN, '', 'session'); cleanup = mountDrill(view, d); }
      else { shell(l.titre, 'Le cours', '#/finales', FIN, '', 'session'); cleanup = viewCourse(view, l); } }
    else if (p[0] === 'finales') { shell('Finales', '', null, FIN); cleanup = viewEndgames(view, q.get('v') === 'jouees' ? 'jouees' : 'lecons'); }
    else if (p[0] === 'finale' && p[1]) { const g = store.games.find(x => x.id === decodeURIComponent(p[1])), back = `#/finale/${p[1]}`;
      if (!g) { location.replace('#/finales'); return; }
      if (p[2]) { shell('Rejoue ce moment', `contre ${g.opp}`, back, FIN, '', 'session'); let off = () => { /* pas encore monté */ }, gone = false; cleanup = () => { gone = true; off(); };
        turnDrill(g, +p[2]).then(d => { if (gone) return; if (!d) { location.replace(back); return; } off = mountDrill(view, d); }); }
      else { shell('Ta finale', `contre ${g.opp}`, '#/finales', FIN); cleanup = viewEndgame(view, g); } }
    else if (p[0] === 'lecon') { shell('Bilan', '', null, null); viewLessonEnd(view); }
    else if (p[0] === 'wood') { const v = q.get('v'), by = v === 'type' ? 'Par type de faute' : ''; shell(by || 'Exercices', '', by ? WOOD : q.get('r') ? backOf(q, WOOD) : null, WOOD); viewWood(view, q); }
    else if (p[0] === 'explorer') { const back = backOf(q, TRAIN); shell('Explorer une position', q.get('fen') ? 'Le moteur montre le meilleur coup' : '', back, TRAIN, '', 'board');
      cleanup = mountFreeExplorer(view, back, false, q.get('fen') ?? undefined, q.get('o') === 'b' ? 'b' : 'w'); }
    else if (p[0] === 'progres' || p[0] === 'parties') { const v = q.get('v'), tab = p[0] === 'parties' || v === 'parties' ? 'parties' : v === 'chiffres' ? 'chiffres' : 'bilan';
      if (tab === 'parties') shell('Toutes tes parties', '', '#/', '#/'); else if (tab === 'chiffres') shell('Tous tes chiffres', '', PROG, PROG); else shell('Progrès', '', null, PROG); viewGames(view, tab); }
    else if (p[0] === 'profil') { shell('Ta carte joueur', '', PROG, PROG); viewProfile(view); }
    else if (p[0] === 'reglages') { shell('Réglages', '', '#/', '#/reglages'); viewSettings(view); }
    else { shell('Chess Drill', '', null, '#/'); viewHome(view, Math.max(0, Math.floor(+(q.get('j') ?? 0)) || 0)); }
  }
  window.scrollTo(0, 0);
}

/** Prépare en tâche de fond ce que Progrès, Finales et Exercices calculent sur chaque partie ou chaque faute, pour qu'ouvrir ces pages soit immédiat. */
function warm() {
  const list = [...store.games].sort((a, b) => b.t - a.t), quiet = [...store.faults]; let i = 0;
  // par tranches courtes, pour ne jamais bloquer un appui
  const step = () => { const t = performance.now(); while (i < list.length && performance.now() - t < 14) { const g = list[i++]; gameStructure(g.sans); if (i <= 80) endgameStart(g); } while (quiet.length && performance.now() - t < 14) isCalm(quiet.pop()!); if (i < list.length || quiet.length) setTimeout(step, 10); };
  setTimeout(step, 250);
}

async function boot() {
  await loadStore(); const s = store.state.settings; setSound(s.son === true); setSoundSet(String(s.soundSet ?? 'classique'));
  if (s.palette || s.mode || s.board) applyLook({ palette: s.palette, mode: s.mode, board: s.board });
  window.addEventListener('hashchange', route); route(); warm();
  // Nouvelles parties et progression des autres appareils : on rafraîchit l'écran d'accueil si quelque chose est arrivé.
  // (seulement sur les écrans de liste : une revue ou un exercice en cours n'est pas interrompu)
  sync().then(r => { if (r.games) warm(); if ((r.games || r.lines) && /^(#\/?)?(rep|wood|parties|progres|entrainer|structures|plans)?$/.test(location.hash)) route(); }).catch(() => { /* hors ligne : l'app reste utilisable */ });
  // Tes dernières parties Chess.com, puis leur analyse sur l'appareil, sans attendre la nuit : à l'ouverture et quand tu reviens dans l'app.
  const listed = () => /^(#\/?)?(progres|parties|finales)?$/.test(location.hash);
  window.addEventListener(DEBRIEF, () => { if (/^(#\/?)?$/.test(location.hash)) viewHome(view); });
  void refreshGames().then(n => { if (n > 0 && listed()) route(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshGames(); });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js');
}
boot().catch(e => { view.innerHTML = `<p class="status err">L'app n'a pas pu démarrer : ${esc((e as Error).message)}</p>`; });
