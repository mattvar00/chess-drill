/**
 * Les gestes de l'app. Une seule famille de mouvements : ça part vite, ça dépasse un peu, ça se pose. Chaque animation répond à quelque chose
 * que tu viens de faire, ou montre ce qu'il faut faire ; rien ne tourne dans le vide. Tout passe par `transform`, donc rien ne se décale,
 * et rien ne bouge si le téléphone demande moins d'animations.
 */
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
export const SPRING = 'cubic-bezier(.3,1.6,.5,1)', OUT = 'cubic-bezier(.2,.8,.2,1)';
const run = (el: Element | null | undefined, k: Keyframe[], o: KeyframeAnimationOptions) => (!el || calm() || !el.animate ? null : el.animate(k, o));

/** Un saut : la pièce se tasse, monte, retombe et s'écrase un peu. */
export function hop(el: Element | null | undefined, h = 26, delay = 0): Animation | null {
  return run(el, [
    { transform: 'none', transformOrigin: '50% 90%', easing: 'ease-out' }, { transform: 'scale(1.1,.86)', transformOrigin: '50% 90%', offset: .18, easing: OUT },
    { transform: `translateY(-${h}%) scale(.95,1.07)`, transformOrigin: '50% 90%', offset: .52, easing: 'cubic-bezier(.5,0,.9,.5)' },
    { transform: 'scale(1.09,.9)', transformOrigin: '50% 90%', offset: .8, easing: 'ease-out' }, { transform: 'none', transformOrigin: '50% 90%' }], { duration: 480, delay });
}
/** Non : un petit mouvement de tête. */
export const nope = (el: Element | null | undefined) => run(el, [0, -7, 6, -4, 3, 0].map(d => ({ transform: `translateX(${d}%)` })), { duration: 340, easing: 'ease-out' });
/** Un bouton qui se rappelle à toi. */
export const nudge = (el: Element | null | undefined) => run(el, [{ transform: 'none' }, { transform: 'scale(1.05)', offset: .35 }, { transform: 'scale(.99)', offset: .7 }, { transform: 'none' }], { duration: 420, easing: OUT });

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
  const eye = new IntersectionObserver(L => { let i = 0; for (const x of L) if (x.isIntersecting) { const e = x.target as HTMLElement; eye.unobserve(e); e.style.setProperty('--k', String(i++)); e.classList.remove('wait'); e.classList.add('go'); each?.(e); } }, { threshold: .2 });
  els.forEach(e => eye.observe(e));
}
