/**
 * Sous l'échiquier, la même chose que dans un film : tes chances en grand, une phrase, et la courbe de la partie. La courbe s'arrête au
 * coup de la question, puis se sépare : en rouge ce que ton coup en a fait, en vert ce que le bon coup en fait. Trouver, c'est la voir remonter.
 */
import { $ } from '../ui/dom';

const FORK = 72, END = 96, y = (v: number) => 6 + (100 - v) * .88, ease = (k: number) => 1 - (1 - k) ** 3;
let uid = 0;
export interface Readout {
  /** Une nouvelle question : les chances de la partie jusqu'au coup, et là où ton coup t'a mené. */
  start: (w: number[], from: number, to: number) => void;
  /** Suivre un des deux chemins : le nombre et la courbe y vont. */
  go: (path: 'you' | 'best' | 'fork', ms?: number) => void;
  say: (head: string, text: string, cls?: string) => void; shake: () => void; stop: () => void;
  /** Montrer le nombre, ou le taire : pendant la question il donnerait la réponse. */
  number: (on: boolean) => void;
}
export function mountReadout(el: HTMLElement): Readout {
  const id = `ro${++uid}`; el.classList.add('read');
  el.innerHTML = `<div class="fl-say"><b class="fl-n" id="pct"></b><div class="fl-t" id="cue"></div></div>
    <div class="fl-cv" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100"><stop offset=".5" stop-color="var(--ok)"/><stop offset=".5" stop-color="var(--bad)"/></linearGradient></defs>
      <line x1="0" y1="50" x2="100" y2="50" class="fl-mid" vector-effect="non-scaling-stroke"/><path class="ro-a" fill="url(#${id})"/><path class="ro-l ro-old" stroke="url(#${id})" vector-effect="non-scaling-stroke"/><path class="ro-l" id="now" stroke="url(#${id})" vector-effect="non-scaling-stroke"/><path class="ro-l" id="past" stroke="url(#${id})" vector-effect="non-scaling-stroke"/></svg><i id="dot"></i></div>`;
  const pct = $('#pct', el), cue = $('#cue', el), dot = $('#dot', el), past = el.querySelector('#past')!, now = el.querySelector('#now')!, old = el.querySelector('.ro-old')!, area = el.querySelector('.ro-a')!;
  let a = 50, you = 50, v = 50, x = FORK, raf = 0;
  const branch = (to: number, k = 1) => { const x1 = FORK + (END - FORK) * k, m = FORK + (x1 - FORK) * .45; return `M${FORK},${y(a).toFixed(1)} C${m.toFixed(1)},${y(a).toFixed(1)} ${m.toFixed(1)},${y(to).toFixed(1)} ${x1.toFixed(1)},${y(to).toFixed(1)}`; };
  const paint = () => { pct.innerHTML = `${Math.round(v)}<small>%</small>`; pct.className = `fl-n ${v > 57 ? 'up' : v < 43 ? 'down' : ''}`; dot.style.left = `${x}%`; dot.style.top = `${y(v)}%`; now.setAttribute('d', x > FORK + .5 ? branch(v, (x - FORK) / (END - FORK)) : ''); };
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  return {
    start(w, from, to) { cancelAnimationFrame(raf); a = from; you = to; const h = w.length > 1 ? [...w.slice(0, -1), from] : [from, from], n = h.length - 1, p = h.map((q, i) => `${(FORK * i / n).toFixed(2)},${y(q).toFixed(1)}`).join(' L');
      past.setAttribute('d', `M${p}`); area.setAttribute('d', `M0,50 L${p} L${FORK},50 Z`); old.setAttribute('d', ''); v = from; x = FORK; paint(); },
    go(path, ms = 900) { cancelAnimationFrame(raf); const v0 = v, x0 = x, v1 = path === 'you' ? you : a, x1 = path === 'fork' ? FORK : END; if (path === 'best' && Math.abs(you - a) > 1) old.setAttribute('d', branch(you));
      if (calm() || !ms) { v = v1; x = x1; paint(); return; } const t0 = performance.now(), step = (t: number) => { const k = ease(Math.min(1, Math.max(0, (t - t0) / ms))); v = v0 + (v1 - v0) * k; x = x0 + (x1 - x0) * k; paint(); if (k < 1 && el.isConnected) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); },
    say(head, text, cls = '') { cue.innerHTML = `<b class="lead ${cls}">${head}</b>${text}`; cue.classList.remove('in'); void cue.offsetWidth; cue.classList.add('in'); },
    shake() { if (!calm()) pct.animate([0, -6, 6, -4, 4, 0].map(d => ({ transform: `translateX(${d}px)` })), { duration: 320 }); },
    stop() { cancelAnimationFrame(raf); }, number(on) { el.classList.toggle('ask', !on); },
  };
}
