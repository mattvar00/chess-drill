/**
 * Les flèches du coach : une seule idée à la fois, dans la couleur de ce qu'elle dit. La flèche part de sa pièce, le cadre entoure ce qu'elle vise.
 * Trois genres, chacun sa teinte douce et son icône : la prise, l'attaque, la menace (ce qui arrive au coup suivant). Un liseré clair les garde lisibles sur tous les plateaux.
 */
import type { Color } from '../core/types';
import { calm, OUT } from './motion';

export type Genre = 'prise' | 'attaque' | 'menace';
export interface Trait { from: string; to: string; /** Un cavalier tourne à angle droit, comme il saute. */ knight?: boolean }
export interface Idee { genre: Genre; traits: Trait[]; cadres: string[] }

/** Les icônes, dans un carré de 24. Prise : une épée. Attaque : un viseur. Menace : un sablier. */
const ICONE: Record<Genre, string> = {
  prise: '<path d="M20.500 3.500l-.6 3.400-8.900 8.900-2.800-2.800 8.900-8.900z" fill="currentColor" stroke-width="1"/><path d="M5.400 10.600l8 8"/><path d="M8.600 15.400l-4.300 4.300" stroke-width="2.800"/>',
  attaque: '<circle cx="12" cy="12" r="6"/><path d="M12 3v4.500M12 16.500V21M3 12h4.500M16.500 12H21"/><circle cx="12" cy="12" r="1.300" fill="currentColor"/>',
  menace: '<path d="M7 4h10M7 20h10"/><path d="M8.300 4.500c0 4 3.200 5 3.200 7.500s-3.200 3.500-3.200 7.500M15.700 4.500c0 4-3.200 5-3.200 7.500s3.200 3.500 3.200 7.500"/><path d="M9.800 18.800c.6-1.900 1.400-2.400 2.200-3 .8.6 1.600 1.100 2.200 3z" fill="currentColor"/>',
};
export const icone = (g: Genre) => `<svg class="fl-ic" viewBox="0 0 24 24" aria-hidden="true">${ICONE[g]}</svg>`;

type P = [number, number];
const centre = (o: Color, s: string): P => { const f = 'abcdefgh'.indexOf(s[0]), r = +s[1]; return o === 'w' ? [(f + .5) * 100, (8.5 - r) * 100] : [(7.5 - f) * 100, (r - .5) * 100]; };
const vers = (a: P, b: P, d: number): P => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [a[0] + (b[0] - a[0]) / L * d, a[1] + (b[1] - a[1]) / L * d]; };
/** Le tracé d'un trait : du bord de la pièce au bord de sa cible. */
function trace(o: Color, t: Trait): P[] {
  const a = centre(o, t.from), b = centre(o, t.to), k: P | null = t.knight ? (Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]) ? [a[0], b[1]] : [b[0], a[1]]) : null, q = k ?? a, near = k ? 34 : Math.hypot(b[0] - a[0], b[1] - a[1]) < 150 ? 30 : 40;
  return [vers(a, k ?? b, near), ...(k ? [k] : []), vers(b, q, 46)];
}
/** Durées, en millisecondes : la flèche part, puis le cadre se pose avec l'icône. */
const TIR = 300, POSE = 160;
let rang = 0;
/** Dessine l'idée dans le calque des flèches. `anime` : elle part de la pièce et arrive sur sa cible. Rend une promesse tenue quand tout est posé. */
export async function tirer(svg: SVGSVGElement, orient: Color, idee: Idee, anime = true): Promise<void> {
  const moi = String(++rang); svg.dataset.idee = moi;
  const T = idee.traits.map(t => trace(orient, t)), deg = (a: P, b: P) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  // l'icône se pose sur la pièce qui agit, du côté opposé à la flèche : le trait reste entier, même très court
  const s0 = centre(orient, idee.traits[0].from), [u, v] = T[0], R = 26, bord = (n: number) => Math.min(770, Math.max(30, n)), m: P = [bord(s0[0] + (v[0] > u[0] + 1 ? -34 : 34)), bord(s0[1] + (v[1] < u[1] - 1 ? 34 : -34))];
  const d = (p: P[]) => `M${p.map(q => q.map(n => n.toFixed(1)).join(' ')).join('L')}`, pose = (p: P[], i: number, r: number) => `translate(${p[i][0].toFixed(1)}px,${p[i][1].toFixed(1)}px) rotate(${r.toFixed(1)}deg)`;
  const bout = (p: P[]) => pose(p, p.length - 1, deg(p[p.length - 2], p[p.length - 1])), tete = (c: string) => T.map((p, i) => `<path class="fl-t ${c}" data-i="${i}" style="transform:${bout(p)}" d="M-4 -23L34 0L-4 23Z"/>`).join(''), tige = (c: string) => T.map(p => `<path class="fl-l ${c}" pathLength="1" d="${d(p)}"/>`).join('');
  svg.innerHTML = `<g class="fl fl-${idee.genre}">${idee.cadres.map(c => { const [x, y] = centre(orient, c); return `<rect class="fl-c" x="${x - 45}" y="${y - 45}" width="90" height="90" rx="12"/>`; }).join('')}${tige('bord')}${tete('bord')}${tige('')}${tete('')}<g class="fl-i" style="transform:translate(${m[0]}px,${m[1]}px)"><circle r="${R}"/><svg x="${-R * .7}" y="${-R * .7}" width="${R * 1.4}" height="${R * 1.4}" viewBox="0 0 24 24">${ICONE[idee.genre]}</svg></g></g>`;
  if (!anime || calm()) return;
  const opt = { duration: TIR, easing: OUT, fill: 'backwards' } as const, all: Animation[] = [];
  svg.querySelectorAll<SVGPathElement>('.fl-l').forEach(e => all.push(e.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], opt)));
  svg.querySelectorAll<SVGPathElement>('.fl-t').forEach(e => { const p = T[+e.dataset.i!], n = p.length - 1; let L = 0; const at = p.map((q, i) => (L += i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0));
    const K: Keyframe[] = [{ transform: pose(p, 0, deg(p[0], p[1])), offset: 0 }]; if (n === 2) { const r1 = deg(p[0], p[1]); let r2 = deg(p[1], p[2]); if (r2 - r1 > 180) r2 -= 360; if (r1 - r2 > 180) r2 += 360; K.push({ transform: pose(p, 1, r1), offset: at[1] / L }, { transform: pose(p, 1, r2), offset: Math.min(1, at[1] / L + .001) }, { transform: pose(p, 2, r2), offset: 1 }); } else K.push({ transform: pose(p, 1, deg(p[0], p[1])), offset: 1 });
    all.push(e.animate(K, opt)); });
  svg.querySelectorAll<SVGElement>('.fl-c, .fl-i').forEach(e => all.push(e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: POSE, delay: TIR * .6, easing: 'linear', fill: 'backwards' })));
  await Promise.all(all.map(a => a.finished.catch(() => null)));
}
/** L'idée s'efface pendant que la pièce part. */
export function ranger(svg: SVGSVGElement): void { const g = svg.querySelector('.fl'); if (!g) return; if (calm()) { g.remove(); return; } g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'linear', fill: 'forwards' }).finished.then(() => g.remove()).catch(() => null); }
