/**
 * Les gestes de l'app. Une seule chose voyage : une pièce qu'on joue. Tout le reste répond par la lumière (une case s'éclaire, un texte
 * arrive en fondu) : rien ne se soulève, ne s'écarte ni ne revient. Et rien ne bouge si le téléphone demande moins d'animations.
 */
import { settled } from '../app/morph';

export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
export const OUT = 'cubic-bezier(.2,.8,.2,1)';
const run = (el: Element | null | undefined, k: Keyframe[], o: KeyframeAnimationOptions) => (!el || calm() || !el.animate ? null : el.animate(k, o));

/** Une pièce lâchée se pose : elle était plus grande sous le doigt, elle reprend sa taille. */
export const land = (el: Element | null | undefined) => run(el, [{ transform: 'scale(1.05)' }, { transform: 'none' }], { duration: 110, easing: OUT });
/** Un texte remplacé arrive en fondu, sur place. */
export const swapIn = (el: Element | null | undefined) => run(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 130, easing: 'linear' });
/** Un bouton qui se rappelle à toi : il s'éclaire une fois. */
export const nudge = (el: Element | null | undefined) => run(el, [{ filter: 'none' }, { filter: 'brightness(1.18)', offset: .3 }, { filter: 'none' }], { duration: 420, easing: 'ease-out' });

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
