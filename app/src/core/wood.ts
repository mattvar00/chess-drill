/** Ce qu'une faute a coûté, son âge, et l'indice de son thème. Logique pure. */
import type { Fault } from './analysis';
import type { PosState } from './types';

export type PosStates = Record<string, PosState | undefined>;
/** Chances de gain perdues par le coup joué en partie (points de %). */
export const drop = (f: Fault) => f.played.wp_before - f.played.wp_after;
export const faultTime = (f: Fault) => Date.parse(f.date.replace(/\./g, '-') + 'T12:00:00Z');
export const ageDays = (f: Fault, now = Date.now()) => Math.max(0, (now - faultTime(f)) / 864e5);

const HINTS: Record<string, string> = {
  'Échec gagnant raté': 'Passe en revue tous tes échecs avant de jouer un coup calme.',
  'Pièce à prendre': 'Une pièce adverse est mal défendue. Compte, puis encaisse.',
  'Capture gagnante ratée': 'Une prise rapporte du matériel. Calcule-la jusqu\'au bout avant de la rejeter.',
  'Pièce en prise oubliée': 'Une de tes pièces est attaquée. Sauve-la, ou trouve plus fort.',
  'Pièce déposée en prise': 'La case où tu veux aller est-elle sûre ? Compte attaquants et défenseurs.',
  'Pièce mise en prise': 'Que défend la pièce que tu veux bouger ? Regarde ce qui reste en l\'air.',
  'Échec adverse ignoré': 'Quels échecs l\'adversaire aura-t-il après ton coup ?',
  'Coup calme': 'Pas de tactique immédiate : cherche le coup le plus utile et vérifie la réponse adverse.',
  'Pion perdu': 'Un pion va tomber. Compte qui l\'attaque et qui le défend.',
  'Menace ignorée': 'Que menace son dernier coup ? Réponds à la menace avant de jouer ton idée.',
  'Mat adverse ignoré': 'Ton roi est en danger : regarde ses échecs avant tout.',
  'Mat raté': 'Il y a un mat : essaie chaque échec jusqu\'au bout.',
  'Tactique ratée': 'Un coup gagne du matériel : cherche les fourchettes, les clouages et les attaques doubles.',
  'Mauvaise reprise': 'Il vient de prendre : choisis bien la pièce qui reprend.',
};
export const themeHint = (theme: string) => HINTS[theme] ?? 'Échecs, prises, menaces : vérifie-les dans cet ordre.';
