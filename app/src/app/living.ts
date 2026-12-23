/**
 * L'échiquier est le menu d'une ouverture.
 * Il s'ouvre sur la position où elle se sépare. Des flèches montrent ce que tes adversaires y ont joué contre toi : large, c'est fréquent.
 * Toucher une flèche (ou jouer le coup sur l'échiquier, ou toucher son nom) y mène ; ta réponse du cours suit, et de nouvelles flèches
 * apparaissent. « Apprendre » suit l'endroit où tu es. Rien à lire pour choisir : on va vers ce qu'on te joue.
 */
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { openingLines, type OpeningLine } from '../core/trunk';
import { chapParts, lineTitle } from '../core/names';
import type { Color, Game } from '../core/types';
import { Board } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { BR } from './store';
import { lineStatus } from './trunk';

interface Reply { uci: string; san: string; /** Tes parties où il a joué ce coup. */ n: number; lines: OpeningLine[] }
interface Spot { fen: string; n: number; next: Map<string, { san: string; n: number; lines: OpeningLine[] }> }
export interface LivingOpts { ids: string[]; side: Color; games: Game[]; play: string; back: string }
/** Jusqu'où on suit une partie : au-delà, chaque partie est seule. */
const DEEP = 26, SHOW = 4;

/** Toutes les positions du cours et de tes parties : ce qui s'y joue ensuite. Les transpositions se rejoignent, puisqu'on range par position. */
function atlas(o: LivingOpts): Map<string, Spot> {
  const A = new Map<string, Spot>(), at = (fen: string) => { const k = fenKey(fen); let s = A.get(k); if (!s) A.set(k, s = { fen, n: 0, next: new Map() }); return s; };
  const walk = (moves: (c: Chess) => Move | null, on: (s: Spot, m: Move) => void) => { const c = new Chess(); for (let i = 0; i < DEEP + 14; i++) { const s = at(c.fen()), m = moves(c); if (!m) return; on(s, m); } };
  const step = (s: Spot, m: Move) => { const u = uciOf(m); let x = s.next.get(u); if (!x) s.next.set(u, x = { san: m.san, n: 0, lines: [] }); return x; };
  for (const l of openingLines(o.ids)) { const mv = BR[l.line].br.moves; let i = 0; walk(c => i < mv.length ? tryMove(c, uciToObj(mv[i++].uci)) : null, (s, m) => { const x = step(s, m); if (!x.lines.includes(l)) x.lines.push(l); }); }
  for (const g of o.games) { let i = 0; walk(c => i < Math.min(DEEP, g.sans.length) ? tryMove(c, g.sans[i++]) : null, (s, m) => { s.n++; step(s, m).n++; }); }
  return A;
}
/** Longueur d'un coup : deux flèches sur la même ligne se lisent si la courte passe devant. */
const far = (u: string) => Math.hypot(u.charCodeAt(2) - u.charCodeAt(0), +u[3] - +u[1]);
const num = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}${san}`;

/** Une flèche pleine, dans un dessin de 800 × 800 : `w` sa largeur. Elle part du bord de la pièce, pas de son centre. */
function arrow(side: Color, uci: string, w: number): { d: string; x: number; y: number } {
  const c = (s: string): [number, number] => { const f = s.charCodeAt(0) - 97, r = +s[1]; return side === 'w' ? [f * 100 + 50, (8 - r) * 100 + 50] : [(7 - f) * 100 + 50, (r - 1) * 100 + 50]; };
  const [x1, y1] = c(uci.slice(0, 2)), [x2, y2] = c(uci.slice(2, 4)), L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, px = -uy, py = ux, h = w / 2, H = w / 2 + 16, len = Math.min(44 + w * .3, L * .6);
  const P = (t: number, o: number) => `${(x1 + ux * t + px * o).toFixed(1)},${(y1 + uy * t + py * o).toFixed(1)}`, a = 30, b = L - len + 14, e = L + 14;
  return { d: `M${P(a, h * .55)} L${P(b, h)} L${P(b, H)} L${P(e, 0)} L${P(b, -H)} L${P(b, -h)} L${P(a, -h * .55)} Z`, x: x2, y: y2 };
}

export function mountLiving(root: HTMLElement, o: LivingOpts): () => void {
  const A = atlas(o), him: Color = o.side === 'w' ? 'b' : 'w', timers = new Set<ReturnType<typeof setTimeout>>(), later = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f(); }, ms); timers.add(t); };
  const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, spot = (g: Chess) => A.get(fenKey(g.fen()));
  /** Ce qu'il joue ici : d'abord ce qu'on t'a joué, puis ce que le cours prévoit. */
  const replies = (g: Chess): Reply[] => [...(spot(g)?.next ?? [])].map(([uci, x]) => ({ uci, ...x })).sort((a, b) => b.n - a.n || b.lines.length - a.lines.length);
  const mine = (g: Chess): string | null => { const l = [...(spot(g)?.next ?? [])].filter(([, x]) => x.lines.length).sort((a, b) => b[1].lines.length - a[1].lines.length)[0]; return l ? l[0] : null; };
  // les coups joués, et les étapes où revenir (toujours une position où c'est à lui)
  let moves: string[] = [], stops: number[] = [], busy = false;
  const game = (n = moves.length) => { const g = new Chess(); for (const u of moves.slice(0, n)) tryMove(g, uciToObj(u)); return g; };
  // le départ : on avance tant que presque tout le cours passe par la même réponse, jusqu'à la première vraie séparation ; la flèche remonte jusqu'au coup 1
  { const g = new Chess(); for (let k = 0; k < 16; k++) { let u: string | null;
      if (g.turn() === o.side) u = mine(g); else { const R = replies(g).sort((a, b) => b.lines.length - a.lines.length), r = R[0]; u = r && r.lines.length >= .8 * R.reduce((a, x) => a + x.lines.length, 0) && r.lines.length ? r.uci : null; if (u) stops.push(moves.length); }
      if (!u || !tryMove(g, uciToObj(u))) break; moves.push(u); }
    if (g.turn() === o.side && moves.length) moves.pop(); }
  stops.push(moves.length);
  // de retour d'une leçon, on retrouve l'endroit où l'on était
  const KEY = `cd_lv_${o.ids[0]}`, saved = (() => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { m: string[]; s: number[] } | null; } catch { return null; } })();
  if (saved) { moves = saved.m; stops = saved.s; }
  const keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify({ m: moves, s: stops })); } catch { /* pas de stockage */ } };

  root.innerHTML = `<div class="lv-b"><div id="board"></div><svg class="lv-ar" viewBox="0 0 800 800" aria-hidden="true"></svg></div><div class="lv-s"><div class="lv-h" id="lvh" aria-live="polite"></div><div id="lvr"></div></div><div class="cdock" id="lvd"></div>`;
  const svg = root.querySelector<SVGSVGElement>('.lv-ar')!, board = new Board($('#board', root), { movable: () => busy ? null : game().turn() === him ? him : null, onMove: m => go(uciOf(m)) });
  /** Le nom d'un coup : celui de sa variante s'il en ouvre une seule, sinon la ligne quand il n'en reste qu'une. */
  const nameOf = (r: Reply): string => { const ch = new Set(r.lines.map(l => BR[l.line].br.ch ?? '')); if (r.lines.length === 1) return lineTitle(BR[r.lines[0].line].br.titre); if (ch.size !== 1) return '';
    const all = new Set(replies(game()).flatMap(x => x.lines.map(l => BR[l.line].br.ch ?? ''))); if (all.size === 1) return ''; const c = chapParts([...ch][0]).idea.replace(/^…\S+, /, '').replace(/ : \d+[.…]\S+$/, ''); return c.charAt(0).toUpperCase() + c.slice(1); };
  const known = (ls: OpeningLine[]) => ls.filter(l => lineStatus(l) !== 'new').length;

  function draw(anim = true) {
    const g = game(), R = replies(g), n = R.reduce((a, r) => a + r.n, 0), here = R.flatMap(r => r.lines), shown = R.filter((r, i) => r.lines.length || (r.n > 1 && i < SHOW) || R.length === 1), top = Math.max(1, ...R.map(r => r.n)), last = moves.length ? g.history({ verbose: true }).slice(-1)[0] : null;
    const W = (r: Reply) => n ? 13 + 34 * Math.sqrt(r.n / top) : 22;
    svg.innerHTML = [...shown.slice(0, 6)].sort((a, b) => far(b.uci) - far(a.uci)).map((r, i) => { const a = arrow(o.side, r.uci, W(r)), k = r.lines.length && known(r.lines) === r.lines.length ? ' ok' : r.lines.length ? '' : ' out';
      return `<g class="lv-a${k}" data-u="${r.uci}" style="--i:${i};transform-origin:${a.x}px ${a.y}px"><path class="hit" d="${arrow(o.side, r.uci, 80).d}"/><path d="${a.d}"/></g>`; }).join('');
    svg.classList.toggle('in', anim && !calm()); if (anim) { svg.classList.remove('in'); void svg.getBoundingClientRect(); if (!calm()) svg.classList.add('in'); }
    const back = stops.length > 1 ? `<button type="button" class="iconbtn lv-back" id="lvb" aria-label="Revenir au coup d'avant">${icon('back')}</button>` : '';
    $('#lvh', root).innerHTML = `${back}<h2>${last ? `Après ${esc(num(moves.length - 1, last.san))}` : 'Au premier coup'}${R.length ? ', il joue' : ''}</h2>${n ? `<small>${plural(n, 'partie')}</small>` : ''}`;
    $('#lvr', root).innerHTML = R.length ? shown.map(r => { const nm = nameOf(r), k = known(r.lines), t = r.lines.length;
      return `<button type="button" class="lv-r${!t ? ' out' : k === t ? ' ok' : ''}" data-u="${r.uci}"><b class="lv-m">${esc(num(moves.length, r.san))}</b><span class="lv-n"><span>${nm ? esc(nm) : t ? plural(t, 'ligne') : 'Pas dans ton cours'}</span>${n ? `<i class="lv-w"><i style="width:${Math.round(100 * r.n / top)}%"></i></i>` : ''}</span><span class="lv-c">${r.n ? `${r.n} fois` : ''}<small>${t ? k === t ? 'apprise' + (t > 1 ? 's' : '') : k ? `${k} sur ${t}` : 'à apprendre' : ''}</small></span></button>`; }).join('')
      : `<p class="lv-end">${here.length ? '' : 'Fin de ce que ton cours prévoit ici.'}</p>`;
    // apprendre là où tu es : la première ligne pas encore sue parmi celles qui passent par ici, la plus rencontrée d'abord
    const lines = here.length ? here : linesHere(), l = lines.find(x => lineStatus(x) === 'new') ?? lines.find(x => lineStatus(x) === 'due') ?? lines[0], s = l && lineStatus(l);
    $('#lvd', root).innerHTML = `<a class="btn cside" href="${o.play}">${icon('rook')}Jouer</a>${l ? `<a class="btn pri cgo" href="#/seance?l=${l.line}&r=${o.back}"><b>${s === 'new' ? 'Apprendre' : 'Réviser'}</b><small>${esc(lineTitle(BR[l.line].br.titre))}</small></a>` : ''}`;
  }
  /** Les lignes du cours qui sont passées par le dernier coup, quand il n'y a plus de suite. */
  const linesHere = () => { const g = game(moves.length - 1); return moves.length ? spot(g)?.next.get(moves[moves.length - 1])?.lines ?? [] : []; };
  const show = (anim: boolean) => { const g = game(), h = g.history({ verbose: true }); board.set(g, o.side, h[h.length - 1] ?? null, anim); };
  function go(u: string) {
    if (busy) return; busy = true; svg.innerHTML = ''; moves.push(u); show(true);
    const g = game(), m = mine(g), done = () => { busy = false; stops.push(moves.length); keep(); draw(); };
    if (!m || g.turn() !== o.side) { later(calm() ? 0 : 180, done); return; }
    later(calm() ? 0 : 380, () => { moves.push(m); show(true); later(calm() ? 0 : 180, done); });
  }
  const back = () => { if (busy || stops.length < 2) return; stops.pop(); moves = moves.slice(0, stops[stops.length - 1]); keep(); show(false); draw(); };
  root.addEventListener('click', e => { const t = e.target as Element; if (t.closest('#lvb')) return back(); const x = t.closest<HTMLElement>('[data-u]'); if (x?.dataset.u) go(x.dataset.u); });
  // l'ouverture se joue une fois sous tes yeux, puis les flèches poussent
  if (calm() || saved) { show(false); draw(false); }
  else { const all = moves; moves = []; busy = true; board.set(game(), o.side); let i = 0; const next = () => { if (i >= all.length) { moves = all; busy = false; draw(); return; } moves = all.slice(0, ++i); const g = game(), h = g.history({ verbose: true }); board.set(g, o.side, h[h.length - 1], true, true); later(125, next); }; later(180, next); $('#lvh', root).innerHTML = '<h2>&nbsp;</h2>'; }
  return () => { timers.forEach(clearTimeout); board.destroy(); };
}
