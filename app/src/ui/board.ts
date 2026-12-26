/** Échiquier : toucher-toucher ou glisser-déposer, animation du dernier coup, sons. */
import { Chess, type Move } from '../core/chess';
import type { Color } from '../core/types';
import piecesJson from '../data/pieces.json';
import { calm, land, lift, OUT } from './motion';
import { SFX, unlockAudio } from './sound';

const PIECES = piecesJson as Record<string, string>;
const FILES = 'abcdefgh';
export interface BoardOpts {
  /** Un coup légal a été joué sur le plateau (il n'est pas encore appliqué à la partie). */
  onMove(m: Move): void;
  /** Couleur que l'utilisateur peut déplacer maintenant, ou null si le plateau est verrouillé. */
  movable(): Color | null;
  /** Une pièce touchée alors qu'elle ne se joue pas : l'autre camp, ou l'échiquier est fermé (`side` vide). On dit pourquoi, au lieu de ne rien faire. */
  onDead?(sq: string, side: Color | null): void;
}
/** Glisser en cours. `box` : le plateau mesuré au toucher, pour trouver la case sous le doigt sans interroger le DOM à chaque mouvement. */
interface Drag { from: string; ghost: HTMLElement; img: HTMLElement; w: number; moved: boolean; wasSel: boolean; x0: number; y0: number; box: DOMRect; hover: string | null; x: number; y: number }

/** Dernier geste de l'utilisateur (appui ou touche) : un échiquier ne fait du bruit qu'après un geste fait depuis qu'il est affiché. */
let lastGesture = 0;
if (typeof window !== 'undefined') for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => { lastGesture = performance.now(); }, { capture: true, passive: true });

export class Board {
  /** Moment où l'échiquier est apparu : le coup qu'il joue tout seul en s'ouvrant (premier coup de l'adversaire) reste muet. */
  private born = performance.now();
  private game = new Chess(); private orient: Color = 'w'; private built: Color | null = null;
  private last: Move | null = null; private sel: string | null = null; private legal: Move[] = [];
  private drag: Drag | null = null; private dropped = false; private shown: string[] = []; private pin: { sq: string; text: string; cls: string; label: string } | null = null;

  constructor(private el: HTMLElement, private o: BoardOpts) { el.classList.add('board'); }

  /** Affiche une position. `animate` : fait glisser la pièce du dernier coup et joue son bruit (`quiet` : sans le bruit). */
  set(game: Chess, orient: Color, last: Move | null = null, animate = false, quiet = false) {
    this.endDemo(); this.game = game; this.last = last; this.sel = null; this.legal = []; this.shown = []; this.pin = null;
    if (this.built !== orient) { this.orient = orient; this.build(); }
    const taken = animate && last?.captured && !this.dropped ? this.sq(last.to)?.querySelector('img')?.cloneNode() as HTMLElement | undefined : undefined;
    this.render();
    if (animate && last) {
      if (taken) this.pop(last.to, taken);
      if (this.dropped) land(this.img(last.to));
      if (last.san.includes('#')) this.topple(last.color === 'w' ? 'b' : 'w'); else if (last.san.includes('+')) this.glow(this.king(last.color === 'w' ? 'b' : 'w'), 'chk');
      if (!this.dropped) { this.slide(last.from, last.to);
        if (last.flags.includes('k') || last.flags.includes('q')) { const r = last.color === 'w' ? '1' : '8', k = last.flags.includes('k'); this.slide((k ? 'h' : 'a') + r, (k ? 'f' : 'd') + r); } }
      if (!quiet && lastGesture > this.born) SFX.forMove(last);
    }
    this.dropped = false;
  }
  flash(sq: string, cls: 'good' | 'bad') { const e = this.sq(sq); if (!e) return; e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); if (cls === 'bad') SFX.bad(); }
  /** Une lueur sur une case, sans son : le roi en échec. */
  private glow(sq: string | null, cls: string) { const e = sq ? this.sq(sq) : null; if (!e || calm()) return; e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); setTimeout(() => e.classList.remove(cls), 900); }
  private img(sq: string | null) { return sq ? this.sq(sq)?.querySelector('img') ?? null : null; }
  private king(c: Color): string | null { for (const row of this.game.board()) for (const p of row) if (p && p.type === 'k' && p.color === c) return p.square; return null; }
  /** La pièce prise s'efface sous celle qui arrive. */
  private pop(sq: string, img: HTMLElement) { const e = this.sq(sq); if (!e || calm()) return; img.classList.add('gone'); e.appendChild(img); const a = img.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.9)', opacity: 0 }], { duration: 170, delay: 100, easing: 'ease-out', fill: 'both' }); a.onfinish = () => img.remove(); setTimeout(() => img.remove(), 600); }
  /** Mat : le roi se couche. */
  private topple(c: Color) { const k = this.img(this.king(c)); if (k && !calm()) k.animate([{ transform: 'none', transformOrigin: '50% 92%' }, { transform: 'rotate(-8deg)', transformOrigin: '50% 92%', offset: .3 }, { transform: 'rotate(84deg) translate(-8%,18%)', transformOrigin: '50% 92%', offset: .8 }, { transform: 'rotate(78deg) translate(-8%,18%)', transformOrigin: '50% 92%' }], { duration: 760, delay: 180, easing: 'ease-in', fill: 'forwards' }); }
  /** Un coup refusé : la pièce y va, puis rentre chez elle. À appeler après `set`, quand la position est revenue. */
  refuse(m: Move) {
    this.flash(m.to, 'bad'); const a = this.sq(m.from), b = this.sq(m.to), i = this.img(m.from); if (!a || !b || !i || calm()) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), there = `translate(${rb.left - ra.left}px,${rb.top - ra.top}px)`; i.style.zIndex = '5';
    const an = i.animate([{ transform: there }, { transform: there, offset: .26, easing: 'cubic-bezier(.3,0,.15,1)' }, { transform: 'none' }], { duration: 440 });
    const end = () => { i.style.zIndex = ''; }; an.onfinish = end; an.oncancel = end;
  }
  /** Les pièces d'un camp se soulèvent à peine : toutes ensemble (« c'est elles qui jouent »), ou d'une colonne à l'autre (`wave`, une ligne sue). */
  breathe(c: Color, wave = false) { this.el.querySelectorAll<HTMLElement>('.sq').forEach(e => { const sq = e.dataset.sq!; if (this.game.get(sq as never)?.color !== c) return; const f = sq.charCodeAt(0) - 97; lift(e.querySelector('img'), wave ? 6 : 3.5, wave ? 160 + (this.orient === 'w' ? f : 7 - f) * 32 : 0, wave ? 440 : 320); }); }
  /** La case d'un coup, pour ce qui part d'elle ou y arrive. */
  square(sq: string) { return this.sq(sq); }
  /** Trouvé : sa case s'éclaire, un anneau fin en part, la pièce se soulève à peine. */
  cheer(sq: string) { this.flash(sq, 'good'); lift(this.img(sq), 6, 60); const e = this.sq(sq); if (!e || calm()) return; const r = document.createElement('b'); r.className = 'ring'; r.style.left = `${e.offsetLeft + e.offsetWidth / 2}px`; r.style.top = `${e.offsetTop + e.offsetHeight / 2}px`; r.style.width = `${e.offsetWidth}px`; this.el.appendChild(r); setTimeout(() => r.remove(), 700); }
  private demoing: { stop: () => void; move: [string, string] } | null = null; private again = 0;
  /**
   * Montre un coup sans rien dessiner sur l'échiquier : la pièce fait le trajet, revient, et recommence tant que tu n'as pas joué.
   * Ses deux cases restent éclairées. Touche la pièce, ou n'importe quelle case, et elle rentre.
   */
  demo(from: string, to: string) {
    this.endDemo(); this.guide([from, to]); this.el.dataset.demo = from + to; const a = this.sq(from), b = this.sq(to), i = this.img(from); if (!a || !b || !i || calm()) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), dx = rb.left - ra.left, dy = rb.top - ra.top, lift = `translate(0,-8%) scale(1.06)`, there = `translate(${dx}px,${dy}px)`;
    i.style.zIndex = '5';
    const an = i.animate([{ transform: 'none', easing: OUT }, { transform: lift, offset: .1, easing: 'cubic-bezier(.45,0,.2,1)' }, { transform: `${there} scale(1.06)`, offset: .36, easing: OUT }, { transform: there, offset: .42 }, { transform: there, offset: .62, easing: 'cubic-bezier(.45,0,.2,1)' }, { transform: 'none', offset: .8 }, { transform: 'none' }], { duration: 2300, delay: 260, iterations: Infinity });
    this.demoing = { stop: () => { an.cancel(); i.style.zIndex = ''; }, move: [from, to] };
  }
  private endDemo() { delete this.el.dataset.demo; clearTimeout(this.again); this.demoing?.stop(); this.demoing = null; }
  /** Tu as touché l'échiquier : la démonstration se tait, et reprend si tu ne joues rien. */
  private hush() { const m = this.demoing?.move; if (!m) return; this.endDemo(); const g = this.game, retry = () => { if (this.game !== g || !this.el.isConnected) return; if (this.drag || this.sel) { this.again = window.setTimeout(retry, 1500); return; } this.demo(...m); }; this.again = window.setTimeout(retry, 2500); }
  /** Montre un coup à jouer (découverte d'une variante) : ses deux cases restent en évidence jusqu'au prochain `set`, même si on touche une pièce. Ne redessine pas : l'animation en cours continue. */
  guide(squares: string[]) { this.shown = squares; for (const s of squares) this.sq(s)?.classList.add('hint'); }
  /** Pastille sur une case (« ? » sur un coup adverse), qui reste jusqu'au prochain `set` même si on touche une pièce. */
  mark(b: { sq: string; text: string; cls: string; label: string }) { this.pin = b; this.overlay({ badge: b }); }
  /** Met des cases en évidence (indice). */
  hint(squares: string[]) { this.sel = null; this.legal = []; this.render(); for (const s of squares) this.sq(s)?.classList.add('hint'); }

  /**
   * Dessine par-dessus la position (à rappeler après chaque `set`) : flèches, cases colorées, pastille sur une case.
   * `cls` choisit la couleur (classes CSS .arr-*, .mk-*, .mvb-*).
   */
  overlay(o: { arrows?: { from: string; to: string; cls: string }[]; marks?: { sq: string; cls: string }[]; badge?: { sq: string; text: string; cls: string; label: string } | null; badges?: { sq: string; text: string; cls: string; label: string }[] }) {
    for (const m of o.marks ?? []) this.sq(m.sq)?.classList.add('mk', 'mk-' + m.cls);
    for (const b of [...(o.badge ? [o.badge] : []), ...(o.badges ?? [])]) this.sq(b.sq)?.insertAdjacentHTML('beforeend', `<span class="mvb mvb-${b.cls}" role="img" aria-label="${b.label}">${b.text}</span>`);
    this.svg.innerHTML = arrowShapes(this.orient, o.arrows ?? []);
  }
  private svg!: SVGSVGElement;
  private sq(s: string) { return this.el.querySelector<HTMLElement>(`[data-sq="${s}"]`); }
  private build() {
    this.built = this.orient; this.el.innerHTML = '';
    const ranks = this.orient === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
    const files = this.orient === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
    for (const r of ranks) for (const f of files) {
      const sq = FILES[f] + r, d = document.createElement('div');
      d.className = 'sq ' + ((f + r) % 2 === 1 ? 'd' : 'l'); d.dataset.sq = sq;
      if (r === ranks[7]) d.insertAdjacentHTML('beforeend', `<span class="co f">${FILES[f]}</span>`);
      if (f === files[0]) d.insertAdjacentHTML('beforeend', `<span class="co r">${r}</span>`);
      d.addEventListener('pointerdown', ev => this.down(ev, sq));
      this.el.appendChild(d);
    }
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('viewBox', '0 0 800 800'); this.svg.classList.add('arrows'); this.svg.setAttribute('aria-hidden', 'true');
    this.el.appendChild(this.svg);
  }
  private render() {
    this.el.querySelectorAll<HTMLElement>('.sq').forEach(e => {
      const sq = e.dataset.sq!; e.querySelectorAll('img, .mvb').forEach(i => i.remove());
      e.classList.remove('sel', 'dot', 'cap', 'last', 'hint', 'hover', 'mk', 'has'); e.className = e.className.replace(/\bmk-\S+/g, '').trim();
      const p = this.game.get(sq as never);
      if (p) { const img = document.createElement('img'); img.src = PIECES[p.color + p.type]; img.alt = ''; img.draggable = false; e.appendChild(img); e.classList.add('has'); }
      if (this.last && (sq === this.last.from || sq === this.last.to)) e.classList.add('last');
    });
    this.svg.innerHTML = '';
    for (const s of this.shown) this.sq(s)?.classList.add('hint');
    if (this.pin) this.sq(this.pin.sq)?.insertAdjacentHTML('beforeend', `<span class="mvb mvb-${this.pin.cls}" role="img" aria-label="${this.pin.label}">${this.pin.text}</span>`);
    if (this.sel) { this.sq(this.sel)?.classList.add('sel'); for (const m of this.legal) this.sq(m.to)?.classList.add(m.captured ? 'cap' : 'dot'); }
  }
  private slide(from: string, to: string) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const a = this.sq(from), b = this.sq(to), img = b?.querySelector('img'); if (!a || !b || !img) return;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), dx = ra.left - rb.left, dy = ra.top - rb.top; if (!dx && !dy) return;
    img.style.transition = 'none'; img.style.transform = `translate(${dx}px,${dy}px)`; img.style.zIndex = '5'; void img.offsetWidth;
    img.style.transition = 'transform 170ms cubic-bezier(.25,.9,.35,1)'; img.style.transform = 'translate(0,0)'; setTimeout(() => { img.style.zIndex = ''; }, 190);
  }

  private select(sq: string) { this.sel = sq; this.legal = this.game.moves({ square: sq as never, verbose: true }); }
  /** Met à jour la sélection et les cases jouables sans retoucher les pièces (bien plus rapide qu'un rendu complet). */
  private marks() {
    this.el.querySelectorAll('.sel, .dot, .cap, .hover').forEach(e => e.classList.remove('sel', 'dot', 'cap', 'hover'));
    if (this.sel) { this.sq(this.sel)?.classList.add('sel'); for (const m of this.legal) this.sq(m.to)?.classList.add(m.captured ? 'cap' : 'dot'); }
  }
  private play(to: string): boolean {
    const c = this.legal.filter(m => m.to === to); if (!c.length) return false;
    const m = c.find(x => x.promotion === 'q') ?? c[0];   // promotion : dame par défaut
    this.sel = null; this.legal = []; this.o.onMove(m); return true;
  }
  private down(ev: PointerEvent, sq: string) {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    unlockAudio(); this.hush(); const side = this.o.movable(); if (!side) { this.o.onDead?.(sq, null); return; }
    if (this.sel && this.sel !== sq && this.legal.some(m => m.to === sq)) { ev.preventDefault(); this.play(sq); return; }
    const p = this.game.get(sq as never);
    if (this.sel && (!p || p.color !== side) && ev.pointerType !== 'mouse') { const s2 = this.nearest(ev.clientX, ev.clientY, this.el.getBoundingClientRect()); if (s2) { ev.preventDefault(); this.play(s2); return; } }
    if (p && p.color !== side && !this.sel) { this.o.onDead?.(sq, side); }
    if (!p || p.color !== side) { this.sel = null; this.legal = []; this.marks(); return; }
    ev.preventDefault(); const wasSel = this.sel === sq; this.select(sq); this.marks();
    const e = this.sq(sq)!, img = e.querySelector('img'); if (!img) return; const r = e.getBoundingClientRect();
    const ghost = img.cloneNode() as HTMLElement; ghost.className = 'ghost'; ghost.style.width = ghost.style.height = r.width + 'px'; document.body.appendChild(ghost); img.style.opacity = '0.35';
    this.drag = { from: sq, ghost, img, w: r.width, moved: false, wasSel, x0: ev.clientX, y0: ev.clientY, box: this.el.getBoundingClientRect(), hover: null, x: ev.clientX, y: ev.clientY }; this.place();
    window.addEventListener('pointermove', this.onMove, { passive: false }); window.addEventListener('pointerup', this.onUp); window.addEventListener('pointercancel', this.onCancel);
  }
  /** Pose la pièce tenue sous le doigt : une transformation seulement (pas de recalcul de mise en page). */
  private place() { const d = this.drag; if (d) d.ghost.style.transform = `translate3d(${d.x - d.w / 2}px,${d.y - d.w / 2}px,0) scale(1.15)`; }
  /** Case sous un point de l'écran, calculée depuis la géométrie du plateau. */
  /**
   * Case d'arrivée la plus proche du doigt parmi les coups légaux, si le doigt en est assez près (moins de `r` case).
   * Au toucher, le doigt tombe souvent à cheval sur deux cases : on prend la bonne plutôt que de rater le coup.
   */
  private nearest(x: number, y: number, box: DOMRect, r = 0.8): string | null {
    const fx = ((x - box.left) / box.width) * 8, fy = ((y - box.top) / box.height) * 8; let best: string | null = null, d0 = r;
    for (const m of this.legal) {
      const f = m.to.charCodeAt(0) - 97, rk = +m.to[1], cx = (this.orient === 'w' ? f : 7 - f) + 0.5, cy = (this.orient === 'w' ? 8 - rk : rk - 1) + 0.5;
      const d = Math.hypot(fx - cx, fy - cy); if (d < d0) { d0 = d; best = m.to; }
    }
    return best;
  }
  private at(x: number, y: number, box = this.el.getBoundingClientRect()): string | null {
    const c = Math.floor(((x - box.left) / box.width) * 8), r = Math.floor(((y - box.top) / box.height) * 8);
    if (c < 0 || c > 7 || r < 0 || r > 7) return null;
    return this.orient === 'w' ? FILES[c] + (8 - r) : FILES[7 - c] + (r + 1);
  }
  private onMove = (ev: PointerEvent) => {
    const d = this.drag; if (!d) return; ev.preventDefault(); if (!d.moved && Math.hypot(ev.clientX - d.x0, ev.clientY - d.y0) > 6) d.moved = true;
    d.x = ev.clientX; d.y = ev.clientY; this.place();
    const s = this.at(d.x, d.y, d.box), h = s && this.legal.some(m => m.to === s) ? s : null;
    if (h !== d.hover) { if (d.hover) this.sq(d.hover)?.classList.remove('hover'); if (h) this.sq(h)?.classList.add('hover'); d.hover = h; }
  };
  private endDrag() {
    window.removeEventListener('pointermove', this.onMove); window.removeEventListener('pointerup', this.onUp); window.removeEventListener('pointercancel', this.onCancel);
    const d = this.drag; this.drag = null; if (d) { d.ghost.remove(); d.img.style.opacity = ''; if (d.hover) this.sq(d.hover)?.classList.remove('hover'); } return d;
  }
  private onUp = (ev: PointerEvent) => {
    const d = this.endDrag(); if (!d) return; let to = this.at(ev.clientX, ev.clientY, d.box);
    // pièce lâchée à côté d'une case jouable : on la pose sur la plus proche
    if (d.moved && to !== d.from && !(to && this.legal.some(m => m.to === to))) to = this.nearest(ev.clientX, ev.clientY, d.box, 0.75) ?? to;
    if (to && to !== d.from && this.legal.some(m => m.to === to)) { this.dropped = d.moved; this.play(to); return; }
    if (to === d.from && !d.moved && d.wasSel) { this.sel = null; this.legal = []; }
    this.marks();
  };
  private onCancel = () => { this.endDrag(); this.marks(); };
  /** À appeler quand l'écran est quitté en plein glisser. */
  destroy() { this.endDemo(); this.endDrag(); }
}

/** Petit échiquier fixe (aperçu d'une position). */
export function miniBoard(game: Chess, orient: Color): string {
  const ranks = orient === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8], files = orient === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  let h = '';
  for (const r of ranks) for (const f of files) { const p = game.get((FILES[f] + r) as never); h += `<i class="${(f + r) % 2 === 1 ? 'd' : 'l'}">${p ? `<img src="${PIECES[p.color + p.type]}" alt="">` : ''}</i>`; }
  return `<span class="mini" aria-hidden="true">${h}</span>`;
}

/** Les flèches d'un échiquier vu du côté `orient`, dans un dessin de 800 × 800. */
function arrowShapes(orient: Color, arrows: { from: string; to: string; cls: string }[]): string {
  const c = (s: string): [number, number] => { const f = FILES.indexOf(s[0]), r = +s[1]; return orient === 'w' ? [(f + 0.5) * 100, (8 - r + 0.5) * 100] : [(7 - f + 0.5) * 100, (r - 0.5) * 100]; };
  return arrows.map(a => { const [x1, y1] = c(a.from), [x2, y2] = c(a.to), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const ex = x2 - (dx / L) * 34, ey = y2 - (dy / L) * 34, nx = -dy / L, ny = dx / L;   // la tige s'arrête sous la pointe
    return `<g class="arr arr-${a.cls}"><line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}"/><polygon points="${x2},${y2} ${ex + nx * 26},${ey + ny * 26} ${ex - nx * 26},${ey - ny * 26}"/></g>`; }).join('');
}
/** Les mêmes flèches, à poser sur un petit échiquier. */
export const arrowsSvg = (orient: Color, arrows: { from: string; to: string; cls: string }[]) => `<svg class="arrows" viewBox="0 0 800 800" aria-hidden="true">${arrowShapes(orient, arrows)}</svg>`;

/** Petit échiquier à partir d'une position écrite (FEN). `only` : ne montrer que ces pièces, par exemple « p » pour la structure de pions. */
export function miniFen(fen: string, orient: Color, only?: string): string {
  const rows = fen.split(' ')[0].split('/').map(r => { const out: string[] = []; for (const ch of r) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) out.push(''); else out.push(ch); } return out; });
  let h = '';
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const r = orient === 'w' ? y : 7 - y, f = orient === 'w' ? x : 7 - x, ch = rows[r]?.[f] ?? '', show = ch && (!only || only.includes(ch.toLowerCase()));
    h += `<i class="${(r + f) % 2 === 1 ? 'd' : 'l'}">${show ? `<img src="${PIECES[(ch === ch.toUpperCase() ? 'w' : 'b') + ch.toLowerCase()]}" alt="">` : ''}</i>`; }
  return `<span class="mini" aria-hidden="true">${h}</span>`;
}

/** Image d'une pièce blanche (« p », « n », « b », « r », « q », « k »). */
export const pieceSrc = (k: string) => PIECES['w' + k];
export const pieceImg = (k: string) => PIECES[k];   // k : couleur puis pièce, comme « wn »
