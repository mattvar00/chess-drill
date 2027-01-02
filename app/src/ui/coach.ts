/**
 * Le coach : un cavalier, tourné vers ce qu'il dit. Une seule forme pleine, d'une seule couleur, sans pastille autour ; l'œil, la bouche et la
 * crinière y sont creusés. Son humeur se lit à l'œil et à la bouche. Dessin maison, en SVG. Le Némésis, lui, est le pion noir.
 */
import { enMots, figs, titre } from './notation';

export type Mood = 'idle' | 'talk' | 'happy' | 'oops' | 'party';
const T = (d: string, w = 2.6) => `<path d="${d}" stroke-width="${w}"/>`, OEIL = (x: number, y: number) => `<circle class="o" cx="${x}" cy="${y}" r="2.6"/>`, RIT = T('M22.9 21.6q3.2-3.9 6.4 0') + T('M12.3 30.6Q16 32.2 18.8 28.6', 2);
/** L'humeur : l'œil et la bouche, creusés dans la forme. */
const MOOD: Record<Mood, string> = { idle: OEIL(26.2, 20.6), talk: OEIL(26.2, 20.6) + T('M11.6 31.6Q15 31.8 17.8 29.6', 2), happy: RIT, party: RIT, oops: OEIL(26, 22) + T('M22.2 17.6L28.6 15.6', 2.4) + T('M12.2 32Q14.6 29.6 17.6 30.4', 2) };
let rang = 0;
/** Le cavalier, avec son humeur. `aria-hidden` : ce qu'il dit est dans la bulle. */
export function pawn(mood: Mood = 'idle'): string {
  const id = `cv${++rang}`;
  return `<svg class="coachc m-${mood}" viewBox="5 2 54 60" aria-hidden="true"><mask id="${id}"><rect width="64" height="64" fill="#fff"/><g class="creux">${T('M34.2 14.6C42.3 20.4 45.8 30.6 44.5 43', 2.8)}${MOOD[mood]}</g></mask>
    <g class="body" mask="url(#${id})"><path d="M18.5 49.5C18.8 41.5 27.2 38.2 28.8 31.3L20.6 35.3C16.9 37.1 12.9 36.1 11.3 33.1C9.8 30.3 10.5 27.6 12.4 25.2L20.2 15.4C22.2 12.7 24.6 11.1 27.6 10.3L28.9 5.6C29.2 4.4 30.5 4 31.4 4.8L36.3 9.6C46.3 13.2 51.6 22.6 51.6 33.8C51.6 40.2 50.4 45 49.6 49.5Z"/><rect x="13.5" y="52.3" width="41" height="7.2" rx="3.6"/></g></svg>`;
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
