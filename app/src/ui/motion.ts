/**
 * Les gestes de l'app. Une seule famille de mouvements : ça part vite et ça se pose en douceur, sans rebond de dessin animé. Chaque animation répond à quelque chose
 * que tu viens de faire, ou montre ce qu'il faut faire ; rien ne tourne dans le vide. Tout passe par `transform`, donc rien ne se décale,
 * et rien ne bouge si le téléphone demande moins d'animations.
 */
import { settled } from '../app/morph';

export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
export const OUT = 'cubic-bezier(.2,.8,.2,1)';
const run = (el: Element | null | undefined, k: Keyframe[], o: KeyframeAnimationOptions) => (!el || calm() || !el.animate ? null : el.animate(k, o));

/** L'ampleur des mouvements : 1 = subtil (le réglage de l'app). Un seul endroit la change, tout suit. */
let force = 1;
export const setForce = (f: number) => { force = f; };
export const amp = () => force;
/** Une pièce se soulève à peine et se repose. Une seule courbe, pas d'écrasement, pas de rebond : on le sent plus qu'on ne le voit. */
export const lift = (el: Element | null | undefined, h = 5, delay = 0, ms = 380) => run(el, [{ transform: 'none', easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: `translateY(-${h * force}%)`, offset: .42, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: 'none' }], { duration: ms, delay });
/** Une pièce lâchée se pose : elle était un peu plus grande sous le doigt, elle reprend sa taille. */
export const land = (el: Element | null | undefined) => run(el, [{ transform: `scale(${1 + .07 * force})` }, { transform: 'none' }], { duration: 170, easing: OUT });
/** Une petite lumière va d'un objet à un autre : ce que tu viens de trouver s'inscrit là. */
export function spark(from: Element | null | undefined, to: Element | null | undefined): void {
  if (!from || !to || calm()) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (!a.width || !b.width) return;
  const d = document.createElement('i'); d.className = 'spark'; document.body.appendChild(d); const at = (x: number, y: number, s: number) => `translate(${x}px,${y}px) scale(${s})`;
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const an = d.animate([{ transform: at(x0, y0, 1.6 * force), opacity: 0 }, { transform: at(x0 + (x1 - x0) * .12, y0 + (y1 - y0) * .12, 1.3 * force), opacity: .85, offset: .2 }, { transform: at(x1, y1, .7), opacity: .9, offset: .9 }, { transform: at(x1, y1, .4), opacity: 0 }], { duration: 420, delay: 60, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'backwards' });
  an.onfinish = () => d.remove(); setTimeout(() => d.remove(), 900);
}
/** Un texte remplacé arrive en fondu, à peine plus bas. */
export const swapIn = (el: Element | null | undefined) => run(el, [{ opacity: 0, transform: `translateY(${3 * force}px)` }, { opacity: 1, transform: 'none' }], { duration: 170, easing: OUT });
/** Un bouton qui se rappelle à toi. */
export const nudge = (el: Element | null | undefined) => run(el, [{ transform: 'none' }, { transform: 'scale(1.02)', offset: .4 }, { transform: 'none' }], { duration: 380, easing: OUT });

/** Un nombre qui monte jusqu'à sa valeur. Le texte autour du nombre ne change pas. */
export function countUp(el: HTMLElement, from: number, to: number, ms = 900): void {
  if (calm() || from === to) { el.textContent = String(to); return; }
  const t0 = performance.now(), step = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); el.textContent = String(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

/**
 * Les dessins d'une page (courbes, barres, radar) se tracent quand ils arrivent à l'écran : `.go` lance leur animation (styles.css).
 * Une fois par visite de l'app et par page : en revenant en arrière, on retrouve la page posée.
 */
const drawn = new Set<string>();
export function drawIn(root: HTMLElement, key: string, sel: string, each?: (el: HTMLElement) => void): void {
  if (calm() || drawn.has(key) || typeof IntersectionObserver === 'undefined') return; drawn.add(key);
  const els = [...root.querySelectorAll<HTMLElement>(sel)]; if (!els.length) { drawn.delete(key); return; }
  els.forEach(e => e.classList.add('wait'));
  // l'écran finit d'abord d'arriver, puis il se dessine
  settled(() => {
  const eye = new IntersectionObserver(L => { let i = 0; for (const x of L) if (x.isIntersecting) { const e = x.target as HTMLElement; eye.unobserve(e); e.style.setProperty('--k', String(i++)); e.classList.remove('wait'); e.classList.add('go'); each?.(e); } }, { threshold: .2 });
  els.forEach(e => eye.observe(e)); });
}
