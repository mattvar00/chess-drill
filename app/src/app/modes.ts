/**
 * L'entraînement : quatre modes, au même endroit, toujours à la même place. Un dessin, un mot, une phrase qui dit ce que je fais, et ce qui m'attend.
 * Un seul bouton jaune : le mode conseillé aujourd'hui. Aucun mode ne se lance d'ailleurs sous un autre nom.
 */
import { nemesis } from '../ui/coach';
import { esc, icon, plural } from '../ui/dom';
import { botToday } from './choisir';
import { endToday } from './endgame';
import { lessonsToday } from './lecons';
import { errorsToday } from './loop';

export const MODES = '#/entrainement';
export type Mode = 'nemesis' | 'erreurs' | 'lecons' | 'finales';
const FACE: Record<Mode, () => string> = { nemesis: () => nemesis('smirk'), erreurs: () => '<b aria-hidden="true">??</b>', lecons: () => icon('bulb'), finales: () => icon('king') };
/** Le dessin d'un mode, le même partout où il est nommé. */
export const modeIcon = (m: Mode, small = false) => `<span class="mdi m-${m}${small ? ' sm' : ''}">${FACE[m]()}</span>`;

interface Card { m: Mode; name: string; what: string; now: string; href: string; go: string }
export function modes(): Card[] {
  const b = botToday(), e = errorsToday(MODES), l = lessonsToday(), f = endToday();
  return [
    { m: 'nemesis', name: 'Némésis', what: 'Un bot qui joue sur tes points faibles.', now: b, href: '#/nemesis', go: 'Affronter' },
    { m: 'erreurs', name: 'Erreurs', what: 'Tes pièges, mêlés à des coups tranquilles.', now: e?.now ?? 'Rien à rejouer pour l’instant', href: e?.href ?? '#/jouer', go: 'Rejouer' },
    { m: 'lecons', name: 'Leçons', what: 'Comprends ce que tu refais souvent.', now: l ? plural(l, 'nouvelle', 'nouvelles') : 'Tout est lu', href: '#/lecons', go: 'Lire' },
    { m: 'finales', name: 'Finales', what: 'Apprends à gagner, et à tenir.', now: f, href: '#/finales', go: 'Apprendre' },
  ];
}
/** Le conseil du jour : mes erreurs de la journée tant qu'elles sont fraîches, sinon le Némésis, sinon ce qu'il y a. */
const advised = (L: Card[]): Mode => { const e = errorsToday(MODES); return e?.fresh ? 'erreurs' : L[0].now ? 'nemesis' : e ? 'erreurs' : 'finales'; };
export function viewModes(root: HTMLElement): void {
  const L = modes(), pick = advised(L);
  root.innerHTML = `<header class="pagehead"><h1>Entraînement</h1></header><section class="mds">${L.filter(c => c.m !== 'nemesis' || c.now).map(c => { const on = c.m === pick;
    return `<a class="surf mdc${on ? ' on' : ''}" href="${c.href}">${modeIcon(c.m)}<span class="mdt"><b>${c.name}</b><span>${c.what}</span><small>${esc(c.now)}</small></span>${on ? `<span class="btn pri">${c.go}</span>` : icon('chev', 'chev')}</a>`; }).join('')}</section>`;
}
