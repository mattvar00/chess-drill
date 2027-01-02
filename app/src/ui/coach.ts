/**
 * Le coach : un cavalier, tourné vers ce qu'il dit. Une silhouette qu'on reconnaît en tout petit, sans pastille autour ; son humeur se lit
 * à l'œil, au sourcil et à la bouche. Dessin maison, en SVG. Le Némésis, lui, est le pion noir.
 */
import { enMots, figs, titre } from './notation';

export type Mood = 'idle' | 'talk' | 'happy' | 'oops' | 'party';
const L = (d: string) => `<path class="ln" d="${d}"/>`, OPEN = '<ellipse class="eye" cx="33.5" cy="20.5" rx="5" ry="5.4"/><circle class="face" cx="35.1" cy="20" r="2.9"/><circle class="eye" cx="36.2" cy="18.8" r="1"/>', GLAD = L('M28.8 21.8q4.600-5.600 9.200 0') + L('M29 13.800q4.200-3 8.400-.6') + '<path class="face" d="M44.900 37.400c-3.600 2-7.600.6-9.300-3.400 3 1.300 6 1.500 10 1z"/>';
const MOOD: Record<Mood, string> = {
  idle: OPEN + L('M29.500 13.300q4-2.600 8-.4') + L('M43.600 37.600q-3.200-.2-5.400-2.600'),
  talk: OPEN + L('M29.500 13.300q4-2.600 8-.4') + '<path class="face" d="M44.800 37.900c-3 .9-6-.2-8.300-3.300 2.900 1 5.600 1.100 8.900.9z"/>',
  happy: GLAD, party: GLAD + '<path class="crown" d="M23.500 3.500l-3-8 5.600 2.600 2.600-5.600 3.600 5 5.600-2.600-2 8z"/>',
  oops: '<ellipse class="eye" cx="33.5" cy="21" rx="5" ry="5"/><circle class="face" cx="34.600" cy="22.400" r="2.700"/><circle class="eye" cx="35.500" cy="21.400" r=".9"/>' + L('M29.800 11.800q3.200.2 7.600 3.200') + L('M44 38.200q-2.600-2.300-5.600-1.300'),
};
/** Le cavalier, avec son humeur. `aria-hidden` : ce qu'il dit est dans la bulle. */
export function pawn(mood: Mood = 'idle'): string {
  return `<svg class="coachc m-${mood}" viewBox="0 0 56 60" aria-hidden="true">
    <g class="back"><path d="M25.500 6.200C14 7.500 8.500 17.500 8.500 31c0 8 2.500 14 3.500 20h9l5-30z"/><path d="M18.500 8.600l-6-1.200 1.900 5.600-5.700.9 3.200 4.900-5.200 2.600 4.300 3.900-4.200 4.200 5.200 2.200z"/></g>
    <g class="body"><path d="M26 7.200C16.500 9.800 13.500 19 13.500 30c0 8.500 2.300 14.500 3.100 21H40c0-9-5-12.500-8-17.500 3.500 2.500 6 3.200 8.600 5.700 1.300 1.300 3.200 1.300 4.600.3l2.900-2.200c1.500-1.100 1.800-3.200.7-4.700L42 21.700c-1-6-4.500-10.600-8.500-13L32.300 2.200z"/><path d="M10 58v-3.500c0-2 1.500-3.500 3.500-3.500h29c2 0 3.500 1.500 3.500 3.500V58z"/></g>
    <path class="back" d="M13 51h30.500v2H12.200z" opacity=".7"/><circle class="face" cx="45.600" cy="31.700" r="1.300"/>${MOOD[mood]}</svg>`;
}
const DOTS = (y: number) => [19, 29].map(x => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="3.4"/><circle class="eye" cx="${x + .9}" cy="${y - 1.3}" r=".95"/>`).join('');
/** Le Némésis : le même pion, noir, sourcils froncés, sourire en coin. Il sourit quand je me trompe, il grimace quand je trouve. */
export type Foe = 'smirk' | 'grin' | 'grr';
const FOE: Record<Foe, string> = { smirk: '<path class="ln" d="M19.6 26.6q4.6 2 9-1.8"/>', grin: '<path d="M18.2 24.6q6.4 1.6 11.6 0q-1.6 5.4-5.8 5.4t-5.8-5.4z"/>', grr: '<path class="ln" d="M19.4 27.8q2.3-2.2 4.6 0t4.6 0"/>' };
export const nemesis = (m: Foe = 'smirk'): string => `<svg class="pawnc nemc m-${m}" viewBox="0 0 48 48" aria-hidden="true"><g class="body"><path d="M9 48c0-7 6.5-8.6 8.4-13h13.2c1.9 4.4 8.4 6 8.4 13z"/><rect x="13.5" y="32.6" width="21" height="4.8" rx="2.4"/><circle cx="24" cy="21" r="13.4"/></g><g class="face">${DOTS(20.6)}<path class="ln br" d="M13.6 14.6l9 4M34.4 14.6l-9 4"/>${FOE[m]}</g></svg>`;
export const nemesisSay = (m: Foe, html: string) => `<div class="crow">${nemesis(m)}<div class="cbub">${bulle(html)}</div></div>`;
/** Dans chaque bulle, les coups sont dits avec des mots, et celui du titre est en gras. */
const bulle = (html: string) => tight(enMots(html.replace(/(<p class="lead[^"]*">)(.*?)(<\/p>)/, (_, a, t, z) => a + titre(t) + z)));
/** Jamais un « ? » ni un « % » seul en début de ligne. */
export const tight = (html: string) => figs(html).replace(/ ([?!:;%])/g, '\u00a0$1').replace(/…(?=[\wÀ-ÿ])/g, '…\u2060');
/** Le coach parle : le cavalier à gauche, ce qu'il dit dans une bulle. */
export const coachSay = (mood: Mood, html: string) => `<div class="crow">${pawn(mood)}<div class="cbub">${bulle(html)}</div></div>`;
/**
 * Où parle le coach. Sur téléphone tenu droit, juste sous l'échiquier, au-dessus des boutons : l'échiquier ne change jamais de place.
 * Ailleurs (ordinateur, écran couché) il reste dans la colonne à côté du plateau. Même condition que la mise en page (styles.css),
 * et une seule règle pour tous les écrans où l'on joue. Renvoie vrai quand le coach est passé sous l'échiquier.
 */
export function coachUnderBoard(trainer: HTMLElement, coach: HTMLElement): boolean {
  if (!matchMedia('(max-width:899px) and (orientation:portrait)').matches) return false;
  coach.classList.add('under'); trainer.querySelector('.tboard')!.after(coach); return true;
}
