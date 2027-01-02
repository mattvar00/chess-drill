/**
 * Les flèches du coach : une seule idée à la fois. Un trait fin qui naît sous la pièce et s'affirme jusqu'à sa pointe ; il passe derrière les pièces, jamais dessus.
 * Un cavalier a une courbe. La case visée porte un anneau. Trois teintes douces ; la menace est en pointillé, parce qu'elle n'a pas encore eu lieu.
 */
import type { Color } from '../core/types';
import { calm, OUT } from './motion';

export type Genre = 'prise' | 'attaque' | 'menace';
export interface Trait { from: string; to: string; knight?: boolean }
export interface Idee { genre: Genre; traits: Trait[]; /** Ce qui est visé. */ cadres: string[] }

type P = [number, number];
const centre = (o: Color, s: string): P => { const f = 'abcdefgh'.indexOf(s[0]), r = +s[1]; return o === 'w' ? [(f + .5) * 100, (8.5 - r) * 100] : [(7.5 - f) * 100, (r - .5) * 100]; };
const TIR = 320, POSE = 200;
let rang = 0;
/** Points le long du trait : droit, ou une courbe pour un cavalier. Du centre de la pièce au bord de l'anneau. */
function points(o: Color, t: Trait, anneau: boolean): P[] {
  const a = centre(o, t.from), b = centre(o, t.to), dx = b[0] - a[0], dy = b[1] - a[1], k: P = Math.abs(dy) > Math.abs(dx) ? [a[0], b[1]] : [b[0], a[1]], N = 40, L: P[] = [];
  // la courbe du cavalier : entre le droit et l'angle
  const m: P = t.knight ? [(a[0] + b[0]) / 2 * .35 + k[0] * .65, (a[1] + b[1]) / 2 * .35 + k[1] * .65] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (let i = 0; i <= N; i++) { const u = i / N, v = 1 - u; L.push([v * v * a[0] + 2 * u * v * m[0] + u * u * b[0], v * v * a[1] + 2 * u * v * m[1] + u * u * b[1]]); }
  const stop = anneau ? 47 : 12; return L.filter(p => Math.hypot(p[0] - b[0], p[1] - b[1]) >= stop && Math.hypot(p[0] - a[0], p[1] - a[1]) >= 18);
}
/** Dessine l'idée dans un calque posé sous les pièces. `anime` : elle part de la pièce et arrive sur sa cible. */
export async function tirer(svg: SVGSVGElement, orient: Color, idee: Idee, anime = true): Promise<void> {
  const id = `fl${++rang}`, f = (n: number) => n.toFixed(1);
  const T = idee.traits.map(t => { const p = points(orient, t, idee.cadres.includes(t.to)), z = p[p.length - 1], y = p[p.length - 4] ?? p[0], deg = Math.atan2(z[1] - y[1], z[0] - y[0]) * 180 / Math.PI; return { p, z, deg, d: `M${p.slice(0, -2).map(q => q.map(f).join(' ')).join('L')}` }; });
  const point = idee.genre === 'menace';
  svg.innerHTML = `<g class="fl fl-${idee.genre}"><defs>${T.map((t, i) => `<linearGradient id="${id}g${i}" gradientUnits="userSpaceOnUse" x1="${f(t.p[0][0])}" y1="${f(t.p[0][1])}" x2="${f(t.z[0])}" y2="${f(t.z[1])}"><stop offset="0" stop-color="var(--f)" stop-opacity=".25"/><stop offset=".55" stop-color="var(--f)"/></linearGradient><linearGradient id="${id}h${i}" gradientUnits="userSpaceOnUse" x1="${f(t.p[0][0])}" y1="${f(t.p[0][1])}" x2="${f(t.z[0])}" y2="${f(t.z[1])}"><stop offset="0" stop-color="var(--sq-l)" stop-opacity="0"/><stop offset=".55" stop-color="var(--sq-l)"/></linearGradient><mask id="${id}m${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="800"><path class="fl-m" pathLength="1" d="${t.d}"/></mask>`).join('')}</defs>`
    + idee.cadres.map(c => { const [x, y] = centre(orient, c); return `<circle class="fl-c bord" cx="${x}" cy="${y}" r="42"/><circle class="fl-c" cx="${x}" cy="${y}" r="42"/>`; }).join('')
    + T.map((t, i) => `<g mask="url(#${id}m${i})"><path class="fl-l bord${point ? ' fl-p' : ''}" stroke="url(#${id}h${i})" d="${t.d}"/><path class="fl-l${point ? ' fl-p' : ''}" stroke="url(#${id}g${i})" d="${t.d}"/></g>${['fl-t bord', 'fl-t'].map(c => `<path class="${c}" data-i="${i}" style="transform:translate(${f(t.z[0])}px,${f(t.z[1])}px) rotate(${f(t.deg)}deg)" d="M-30 -21Q-22 0 -30 21Q-13 8 3 0Q-13 -8 -30 -21Z"/>`).join('')}`).join('') + '</g>';
  if (!anime || calm()) return; const all: Animation[] = [];
  svg.querySelectorAll('.fl-m').forEach(e => all.push(e.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: TIR, easing: OUT, fill: 'backwards' })));
  svg.querySelectorAll<SVGPathElement>('.fl-t').forEach(e => { const { p } = T[+e.dataset.i!], K = p.filter((_, i) => i && (i % 4 === 0 || i === p.length - 1)).map((q): Keyframe => { const i = p.indexOf(q), w = p[Math.max(0, i - 3)]; return { transform: `translate(${f(q[0])}px,${f(q[1])}px) rotate(${f(Math.atan2(q[1] - w[1], q[0] - w[0]) * 180 / Math.PI)}deg)` }; }); K[0].opacity = 0; K[1] && (K[1].opacity = 1); all.push(e.animate(K, { duration: TIR, easing: OUT, fill: 'backwards' })); });
  svg.querySelectorAll('.fl-c').forEach(e => all.push(e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: POSE, delay: TIR * .5, easing: 'linear', fill: 'backwards' })));
  await Promise.all(all.map(a => a.finished.catch(() => null)));
}
/** L'idée s'efface pendant que la pièce part. */
export function ranger(svg: SVGSVGElement): void { const g = svg.querySelector('.fl'); if (!g) return; if (calm()) { g.remove(); return; } g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear', fill: 'forwards' }).finished.then(() => g.remove()).catch(() => null); }
