/**
 * Les flèches du coach : une seule idée à la fois. Une seule forme pleine, d'une seule couleur, fine au départ ; elle passe derrière les pièces, jamais dessus.
 * Un cavalier a une courbe. La case visée porte un anneau. Trois teintes douces ; la menace est en pointillé, parce qu'elle n'a pas encore eu lieu.
 */
import type { Idee, Trait } from '../core/idee';
import type { Color } from '../core/types';
import { calm, OUT } from './motion';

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
/** Le corps de la flèche : plein, fin au départ et à peine plus large vers la pointe. */
function lame(p: P[]): string {
  const n = p.length - 1, G: string[] = [], D: string[] = []; p.forEach((a, i) => { const b = p[Math.min(n, i + 1)], c = p[Math.max(0, i - 1)], L = Math.hypot(b[0] - c[0], b[1] - c[1]) || 1, w = 3.5 + 4 * i / n, x = -(b[1] - c[1]) / L * w, y = (b[0] - c[0]) / L * w; G.push(`${(a[0] + x).toFixed(1)} ${(a[1] + y).toFixed(1)}`); D.unshift(`${(a[0] - x).toFixed(1)} ${(a[1] - y).toFixed(1)}`); });
  return `M${G.join('L')}L${D.join('L')}Z`;
}
/** Dessine l'idée dans un calque posé sous les pièces. `anime` : elle part de la pièce et arrive sur sa cible. */
export async function tirer(svg: SVGSVGElement, orient: Color, idee: Idee, anime = true): Promise<void> {
  const id = `fl${++rang}`, f = (n: number) => n.toFixed(1);
  const point = idee.genre === 'menace';
  const T = idee.traits.map(t => { const p = points(orient, t, idee.cadres.includes(t.to)), z = p[p.length - 1], y = p[p.length - 4] ?? p[0], deg = Math.atan2(z[1] - y[1], z[0] - y[0]) * 180 / Math.PI, q = p.filter(a => Math.hypot(a[0] - z[0], a[1] - z[1]) >= 22); return { p, z, deg, axe: `M${q.map(a => a.map(f).join(' ')).join('L')}`, d: point ? `M${q.map(a => a.map(f).join(' ')).join('L')}` : lame(q) }; });
  // une seule forme, d'une seule couleur pleine : ni dégradé, ni contour
  svg.innerHTML = `<g class="fle fle-${idee.genre}"><defs>${T.map((t, i) => `<mask id="${id}m${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="800" height="800"><path class="fle-m" pathLength="1" d="${t.axe}"/></mask>`).join('')}</defs>`
    + idee.cadres.map(c => { const [x, y] = centre(orient, c); return `<circle class="fle-c" cx="${x}" cy="${y}" r="42"/>`; }).join('')
    + T.map((t, i) => `<g mask="url(#${id}m${i})"><path class="${point ? 'fle-p' : 'fle-l'}" d="${t.d}"/></g><path class="fle-t" data-i="${i}" style="transform:translate(${f(t.z[0])}px,${f(t.z[1])}px) rotate(${f(t.deg)}deg)" d="M1 0L-32 -21Q-27 0 -32 21Z"/>`).join('') + '</g>';
  if (!anime || calm()) return; const all: Animation[] = [];
  svg.querySelectorAll('.fle-m').forEach(e => all.push(e.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: TIR, easing: OUT, fill: 'backwards' })));
  // la pointe suit le corps : même avancée le long du trait, et un angle qui tourne sans jamais faire le tour
  svg.querySelectorAll<SVGPathElement>('.fle-t').forEach(e => { const { p, deg } = T[+e.dataset.i!], n = p.length - 1, S = [0]; for (let i = 1; i <= n; i++) S.push(S[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    const K = p.flatMap((q, i): Keyframe[] => { if (i % 4 && i !== n) return []; const k = Math.min(n, Math.max(3, i)), w = p[Math.max(0, k - 3)]; let a = Math.atan2(p[k][1] - w[1], p[k][0] - w[0]) * 180 / Math.PI; a += 360 * Math.round((deg - a) / 360); return [{ transform: `translate(${f(q[0])}px,${f(q[1])}px) rotate(${f(a)}deg)`, offset: S[i] / (S[n] || 1), opacity: i ? 1 : 0 }]; });
    all.push(e.animate(K, { duration: TIR, easing: OUT, fill: 'backwards' })); });
  svg.querySelectorAll('.fle-c').forEach(e => all.push(e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: POSE, delay: TIR * .5, easing: 'linear', fill: 'backwards' })));
  await Promise.all(all.map(a => a.finished.catch(() => null)));
}
/** L'idée s'efface pendant que la pièce part. */
export function ranger(svg: SVGSVGElement): void { const g = svg.querySelector('.fle'); if (!g) return; if (calm()) { g.remove(); return; } g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear', fill: 'forwards' }).finished.then(() => g.remove()).catch(() => null); }
