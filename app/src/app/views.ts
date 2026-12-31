/** Écrans de listes : Aujourd'hui, Répertoire (blocs → systèmes → lignes). */
import { icon } from '../ui/dom';
import { rematch } from './loop';
import { lessonNews } from './lecons';
import { dayPage, playedDays } from './debrief';


/**
 * L'accueil : ta dernière journée de parties (ou une plus ancienne, `j`), puis ma revanche et mes ouvertures du jour.
 */
export function viewHome(root: HTMLElement, j = 0) {
  const tools = `<a class="hicon" href="#/reglages" aria-label="Réglages">${icon('sliders')}</a>`;
  // ce que la journée dit de mes leçons : l'erreur refaite, l'idée réussie
  const list = lessonNews(playedDays()[j] ?? []), openings = list ? `<section class="surf dcard ops"><h2>Leçons du jour</h2>${list}</section>` : '';
  const play = (lost?: string[]) => (lost ? rematch(lost, j ? `#/?j=${j}` : '#/') : '');
  if (!playedDays().length) { root.innerHTML = `<header class="pagehead dy-h"><h1>Tes parties</h1><span class="dy-t">${tools}</span></header><section class="empty"><p>Tes parties apparaîtront ici juste après les avoir jouées sur Chess.com.</p></section>${play()}`; return; }
  dayPage(root, j, play, openings, tools);
}

