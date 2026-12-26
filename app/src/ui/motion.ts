/**
 * Les gestes de l'app. Une seule famille de mouvements : ça part vite et ça se pose en douceur, sans rebond de dessin animé. Chaque animation répond à quelque chose
 * que tu viens de faire, ou montre ce qu'il faut faire ; rien ne tourne dans le vide. Tout passe par `transform`, donc rien ne se décale,
 * et rien ne bouge si le téléphone demande moins d'animations.
 */
import { settled } from '../app/morph';

export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
export const OUT = 'cubic-bezier(.2,.8,.2,1)';
const run = (el: Element | null | undefined, k: Keyframe[], o: KeyframeAnimationOptions) => (!el || calm() || !el.animate ? null : el.animate(k, o));

/** Un petit saut : la pièce se tasse à peine, monte, se pose. */
export function hop(el: Element | null | undefined, h = 16, delay = 0): Animation | null {
  return run(el, [
    { transform: 'none', transformOrigin: '50% 90%', easing: 'ease-out' }, { transform: 'scale(1.04,.95)', transformOrigin: '50% 90%', offset: .18, easing: OUT },
    { transform: `translateY(-${h}%) scale(.99,1.02)`, transformOrigin: '50% 90%', offset: .52, easing: 'cubic-bezier(.5,0,.9,.5)' },
    { transform: 'scale(1.03,.96)', transformOrigin: '50% 90%', offset: .8, easing: 'ease-out' }, { transform: 'none', transformOrigin: '50% 90%' }], { duration: 480, delay });
}
/** Non : un petit mouvement de tête. */
export const nope = (el: Element | null | undefined) => run(el, [0, -7, 6, -4, 3, 0].map(d => ({ transform: `translateX(${d}%)` })), { duration: 340, easing: 'ease-out' });
/** Un bouton qui se rappelle à toi. */
export const nudge = (el: Element | null | undefined) => run(el, [{ transform: 'none' }, { transform: 'scale(1.03)', offset: .4 }, { transform: 'none' }], { duration: 420, easing: OUT });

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
