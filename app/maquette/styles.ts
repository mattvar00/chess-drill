/** Trois façons à nous de montrer une idée, sans flèche copiée ailleurs. Maquette : même entrée que `tirer`. */
import type { Color } from '../src/core/types';
import { calm, OUT } from '../src/ui/motion';
import { pieceImg } from '../src/ui/board';
import type { Idee } from '../src/ui/fleche';

export type Style = 'regard' | 'scene' | 'bascule';
type P = [number, number];
const centre = (o: Color, s: string): P => { const f = 'abcdefgh'.indexOf(s[0]), r = +s[1]; return o === 'w' ? [(f + .5) * 100, (8.5 - r) * 100] : [(7.5 - f) * 100, (r - .5) * 100]; };
const TEINTE = { prise: '#D9694F', attaque: '#2FA3A0', menace: '#8D72CC' } as const;
/** Où sont les yeux, pour chaque pièce : centre et écart, dans sa case de 100. */
const YEUX: Record<string, [number, number, number]> = { p: [0, -12, 10], n: [-6, -12, 11], b: [0, -6, 11], r: [0, 5, 12], q: [0, 13, 12], k: [0, 13, 12] };
/** Les yeux du Némésis : sourcils froncés, pupille vers la cible. Ceux d'une pièce visée : grands ouverts, vers celle qui la regarde. */
function yeux(p: P, kind: string, vers: P[], peur: boolean): string {
  const [dx, dy, e] = YEUX[kind], x = p[0] + dx, y = p[1] + dy, t = vers.reduce((a, b) => [a[0] + b[0] / vers.length, a[1] + b[1] / vers.length], [0, 0]), L = Math.hypot(t[0] - x, t[1] - y) || 1, r = peur ? 11 : 10, px = (t[0] - x) / L * 4, py = (t[1] - y) / L * 4;
  return `<g class="st-y">${[-e, e].map((d, i) => `<circle cx="${x + d}" cy="${y}" r="${r}" fill="#fff" stroke="#15181F" stroke-width="2.600"/><circle cx="${x + d + px}" cy="${y + py}" r="${peur ? 3.4 : 5}" fill="#15181F"/>${peur ? '' : `<path d="M${x + d - 13} ${y - (i ? 5 : 15)}L${x + d + 13} ${y - (i ? 15 : 5)}" stroke="#15181F" stroke-width="7.500" stroke-linecap="round"/><path d="M${x + d - 12} ${y - (i ? 5.500 : 15)}L${x + d + 12} ${y - (i ? 15 : 5.500)}" stroke="#F4F1E8" stroke-width="2.600" stroke-linecap="round"/>`}`).join('')}</g>`;
}
export interface Piece { sq: string; code: string }
/** Dessine. `dessous` est un calque sous les pièces, `dessus` au-dessus. `pieces` : ce qui est sur l'échiquier. */
export async function montrer(style: Style, dessous: SVGSVGElement, dessus: SVGSVGElement, o: Color, I: Idee, pieces: Piece[], fantome: Piece | null, anime = true): Promise<void> {
  const c = TEINTE[I.genre], src = centre(o, I.traits[0].from), on = (s: string) => pieces.find(p => p.sq === s), moi = on(I.traits[0].from)!, buts = [...new Set([...I.traits.map(t => t.to), ...I.cadres])];
  const A: Animation[] = [], jouer = (sel: string, root: Element, K: Keyframe[], d: number, delay = 0) => { if (anime && !calm()) root.querySelectorAll(sel).forEach(e => A.push(e.animate(K, { duration: d, delay, easing: OUT, fill: 'backwards' }))); };
  const cible = (s: string) => { const [x, y] = centre(o, s); return { x, y }; }, coin = (s: string) => { const { x, y } = cible(s); return `x="${x - 50}" y="${y - 50}" width="100" height="100"`; };
  /** Un faisceau : étroit au départ, large comme la cible à l'arrivée. */
  const faisceau = (a: P, b: P, w0: number, w1: number, loin = 0) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, e: P = [b[0] + ux * loin, b[1] + uy * loin]; return `M${a[0] - uy * w0} ${a[1] + ux * w0}L${e[0] - uy * w1} ${e[1] + ux * w1}L${e[0] + uy * w1} ${e[1] - ux * w1}L${a[0] + uy * w0} ${a[1] - ux * w0}Z`; };
  if (I.genre === 'menace') I.cadres.forEach(q => dessus.parentElement!.querySelector<HTMLElement>(`[data-sq="${q}"] img`)?.style.setProperty('opacity', '.18'));
  const spectre = fantome ? `<image class="st-f" href="${pieceImg(fantome.code)}" ${(() => { const { x, y } = cible(fantome.sq); return `x="${x - 46}" y="${y - 46}"`; })()} width="92" height="92" opacity=".72"/>` : '';
  // une menace de mat vise le roi : c'est lui qui a peur, et la pièce sur la case du mat s'efface sous le fantôme
  const roi = pieces.find(p => p.code === (moi.code[0] === 'w' ? 'bk' : 'wk')), visees = I.genre === 'menace' ? (roi ? [roi] : []) : buts.map(s => on(s)).filter((p): p is Piece => !!p && p.code[0] !== moi.code[0]), fin = I.traits.map(t => centre(o, t.to));
  if (style === 'regard') {
    const [dx, dy] = YEUX[moi.code[1]], oeil: P = [src[0] + dx, src[1] + dy];
    dessous.innerHTML = `<defs>${I.traits.map((t, i) => { const b = centre(o, t.to); return `<linearGradient id="rg${i}" gradientUnits="userSpaceOnUse" x1="${oeil[0]}" y1="${oeil[1]}" x2="${b[0]}" y2="${b[1]}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset="1" stop-color="${c}" stop-opacity=".62"/></linearGradient>`; }).join('')}</defs>${I.traits.map((t, i) => `<path class="st-b" fill="url(#rg${i})" d="${faisceau(oeil, centre(o, t.to), 5, 34)}"/>`).join('')}${buts.map(s => { const { x, y } = cible(s); return `<circle class="st-c" cx="${x}" cy="${y}" r="45" fill="${c}"/>`; }).join('')}`;
    dessus.innerHTML = spectre + yeux(src, moi.code[1], fin, false) + visees.map(p => yeux(centre(o, p.sq), p.code[1], [src], true)).join('');
    const ou = dessus.querySelectorAll('.st-y'); ou.forEach((g, i) => { const p = i ? centre(o, visees[i - 1].sq) : src; (g as SVGElement).style.transformOrigin = `${p[0]}px ${p[1]}px`; if (anime && !calm()) A.push(g.animate([{ opacity: 0, transform: 'scaleY(.1)' }, { opacity: 1, transform: 'none' }], { duration: 160, delay: i ? 430 : 0, easing: OUT, fill: 'backwards' })); });
    dessous.querySelectorAll<SVGElement>('.st-b').forEach(e => { e.style.transformOrigin = `${oeil[0]}px ${oeil[1]}px`; }); jouer('.st-b', dessous, [{ opacity: 0, transform: 'scale(.1)' }, { opacity: 1, transform: 'none' }], 260, 150); jouer('.st-c', dessous, [{ opacity: 0 }, { opacity: 1 }], 160, 360);
  } else if (style === 'scene') {
    const pleins = [...new Set([I.traits[0].from, ...buts, ...visees.map(p => p.sq)])];
    dessous.innerHTML = '';
    dessus.innerHTML = `<defs><mask id="sc"><rect width="800" height="800" fill="#fff"/>${pleins.map(s => { const { x, y } = cible(s); return `<circle cx="${x}" cy="${y}" r="52" fill="#000"/>`; }).join('')}</mask></defs><rect class="st-n" width="800" height="800" fill="#0A1220" opacity=".58" mask="url(#sc)"/>${pleins.map((s, i) => { const { x, y } = cible(s); return `<circle class="st-r" cx="${x}" cy="${y}" r="50" fill="none" stroke="${i ? c : '#F4F1E8'}" stroke-width="${i ? 7 : 3}"/>`; }).join('')}${spectre}`;
    jouer('.st-n', dessus, [{ opacity: 0 }, { opacity: .58 }], 300); jouer('.st-r', dessus, [{ opacity: 0 }, { opacity: 1 }], 200, 220);
  } else {
    // les pièces sont en bois : celle qui vise se penche, celle qu'elle vise bascule, et se couche si elle est prise
    const img = (q: string) => dessus.parentElement!.querySelector<HTMLElement>(`[data-sq="${q}"] img.p${on(q)!.code[0]}`), pench = (q: string, deg: number, delay: number) => { const e = img(q); if (!e) return; e.style.transformOrigin = '50% 92%'; A.push(e.animate([{ transform: 'none' }, { transform: `translateX(${Math.abs(deg) > 40 ? -deg * .25 : 0}%) rotate(${deg}deg)` }], { duration: anime && !calm() ? 300 : 1, delay, easing: OUT, fill: 'both' })); };
    dessous.innerHTML = buts.map(q => `<rect class="st-c" ${coin(q)} fill="${c}" opacity=".85"/>`).join(''); dessus.innerHTML = spectre;
    const sens = (a: P, b: P) => (b[0] - a[0] || 1) > 0 ? 1 : -1; pench(I.traits[0].from, sens(src, fin[0]) * 13, 0); visees.forEach(p => pench(p.sq, sens(src, centre(o, p.sq)) * (I.genre === 'prise' ? 62 : 24), 200)); jouer('.st-c', dessous, [{ opacity: 0 }, { opacity: .85 }], 180, 160);
  }
  jouer('.st-f', dessus, [{ opacity: 0 }, { opacity: .72 }], 240, 300);
  await Promise.all(A.map(a => a.finished.catch(() => null)));
}
