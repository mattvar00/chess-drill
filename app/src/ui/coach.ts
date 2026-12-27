/**
 * Le coach : un petit pion qui explique les coups. C'est lui qui avance sur le chemin et qui rêve de promotion ;
 * il porte la couronne quand une variante est réussie. Dessin maison, en SVG, aux couleurs du thème.
 */
export type Mood = 'idle' | 'talk' | 'happy' | 'oops' | 'party';

const DOTS = (y: number) => [19, 29].map(x => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="3.4"/><circle class="eye" cx="${x + .9}" cy="${y - 1.3}" r=".95"/>`).join('');
const SMILE = '<path class="ln" d="M16.2 21.4q2.8-4 5.6 0M26.2 21.4q2.8-4 5.6 0"/>';
const EYES: Record<Mood, string> = { idle: DOTS(20), talk: DOTS(20), happy: SMILE, party: SMILE,
  oops: `${DOTS(21)}<path class="ln" d="M15.6 15.6l5-1.8M32.4 15.6l-5-1.8"/>` };
const MOUTH: Record<Mood, string> = {
  idle: '<path class="ln" d="M20.6 26.4q3.4 2.6 6.8 0"/>',
  talk: '<path d="M20.2 25.8q3.8 4.8 7.6 0z"/>',
  happy: '<path d="M19.4 25.4q4.6 6 9.2 0z"/>',
  party: '<path d="M19.4 25.4q4.6 6 9.2 0z"/>',
  oops: '<path class="ln" d="M21 28.2q3-2.4 6 0"/>',
};
/** Le pion, en buste dans une pastille, avec son humeur (le liseré vire au vert ou au rouge). `aria-hidden` : ce qu'il dit est dans la bulle. */
export function pawn(mood: Mood = 'idle'): string {
  return `<svg class="pawnc m-${mood}" viewBox="0 0 48 48" aria-hidden="true">
    <g class="body"><path d="M9 48c0-7 6.5-8.6 8.4-13h13.2c1.9 4.4 8.4 6 8.4 13z"/><rect x="13.5" y="32.6" width="21" height="4.8" rx="2.4"/><circle cx="24" cy="21" r="13.4"/></g>
    ${mood === 'party' ? '<path class="crown" d="M17 12.4l-1.6-8 4.9 3.4L24 2.6l3.7 5.2 4.9-3.4-1.6 8z"/>' : ''}
    <g class="face">${EYES[mood]}${MOUTH[mood]}</g></svg>`;
}
/** Jamais un « ? » ni un « % » seul en début de ligne. */
export const tight = (html: string) => html.replace(/ ([?!:;%])/g, '\u00a0$1').replace(/…(?=[\wÀ-ÿ])/g, '…\u2060');
/** Le coach parle : le pion à gauche, ce qu'il dit dans une bulle. */
export const coachSay = (mood: Mood, html: string) => `<div class="crow">${pawn(mood)}<div class="cbub">${tight(html)}</div></div>`;
/**
 * Où parle le coach. Sur téléphone tenu droit, juste sous l'échiquier, au-dessus des boutons : l'échiquier ne change jamais de place.
 * Ailleurs (ordinateur, écran couché) il reste dans la colonne à côté du plateau. Même condition que la mise en page (styles.css),
 * et une seule règle pour tous les écrans où l'on joue. Renvoie vrai quand le coach est passé sous l'échiquier.
 */
export function coachUnderBoard(trainer: HTMLElement, coach: HTMLElement): boolean {
  if (!matchMedia('(max-width:899px) and (orientation:portrait)').matches) return false;
  coach.classList.add('under'); trainer.querySelector('.tboard')!.after(coach); return true;
}
