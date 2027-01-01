/**
 * L'échiquier est le menu d'une ouverture.
 * Il s'ouvre sur la position où elle se sépare. Dessous, ce que tes adversaires y ont joué contre toi, le plus fréquent d'abord.
 * On touche un coup, ou on le joue sur l'échiquier : il se joue, ta réponse du cours suit, et la liste change. « Apprendre » suit
 * l'endroit où tu es. Rien n'est dessiné sur l'échiquier : une position se lit mieux nue.
 */
import { rich } from '../ui/notation';
import { tight } from '../ui/coach';
import { Chess, fenKey, tryMove, uciOf, uciToObj } from '../core/chess';
import { courseAt, filOf, openingLines, type OpeningLine } from '../core/trunk';
import { chapParts, lineTitle } from '../core/names';
import type { Color, Game } from '../core/types';
import { Board } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { settled } from './morph';
import { BR } from './store';
import { lineStatus } from './trunk';

interface Reply { uci: string; san: string; /** Tes parties où il a joué ce coup. */ n: number; lines: OpeningLine[] }
interface Spot { fen: string; n: number; next: Map<string, { san: string; n: number; lines: OpeningLine[] }> }
export interface LivingOpts { /** Où j'en suis : trois comptes, sous l'échiquier. */ info?: string; /** La ligne à revoir d'abord, quand le début me coûte. */ fix?: OpeningLine | null; ids: string[]; side: Color; games: Game[]; play: string; back: string; /** Le nom de l'ouverture. */ title: string; /** Le nom et la page de l'ouverture qui contient un cours. */ other: (sys: string) => { name: string; url: string } | null }
/** Jusqu'où on suit une partie : au-delà, chaque partie est seule. */
const DEEP = 26, SHOW = 4;

/** Un coup déjà calculé ne se recalcule pas : le début des lignes et des parties est presque toujours le même. */
interface Hop { uci: string; san: string; fen: string }
const hops = new Map<string, Hop | null>(), START = new Chess().fen();
const hopTo = (fen: string, m: string, uci: boolean): Hop | null => { const k = `${fen}|${m}`; let h = hops.get(k); if (h === undefined) { const c = new Chess(fen), x = tryMove(c, uci ? uciToObj(m) : m); hops.set(k, h = x && { uci: uciOf(x), san: x.san, fen: c.fen() }); } return h; };
const atlases = new Map<string, Map<string, Spot>>();
/** Toutes les positions du cours et de tes parties : ce qui s'y joue ensuite. Les transpositions se rejoignent, puisqu'on range par position. Gardé tant qu'aucune partie n'arrive. */
function atlas(o: LivingOpts): Map<string, Spot> {
  const id = `${o.ids.join()}:${o.games.length}:${o.games.reduce((a, g) => Math.max(a, g.t), 0)}`, kept = atlases.get(id); if (kept) return kept;
  const A = new Map<string, Spot>(), at = (fen: string) => { const k = fenKey(fen); let s = A.get(k); if (!s) A.set(k, s = { fen, n: 0, next: new Map() }); return s; };
  const step = (s: Spot, m: Hop) => { let x = s.next.get(m.uci); if (!x) s.next.set(m.uci, x = { san: m.san, n: 0, lines: [] }); return x; };
  for (const l of openingLines(o.ids)) { let fen = START; for (const mv of BR[l.line].br.moves.slice(0, DEEP + 14)) { const h = hopTo(fen, mv.uci, true); if (!h) break; const x = step(at(fen), h); if (!x.lines.includes(l)) x.lines.push(l); fen = h.fen; } at(fen); }
  // une partie se suit tant que le cours ou une autre partie y passe, puis encore un peu : au-delà, elle est seule
  const seen = new Map<string, number>(), roads = o.games.map(g => { let p = ''; return g.sans.slice(0, DEEP).map(m => { p += ` ${m}`; seen.set(p, (seen.get(p) ?? 0) + 1); return p; }); });
  o.games.forEach((g, j) => { let fen = START, alone = 0; for (let i = 0; i < roads[j].length && alone < 3; i++) { const s = at(fen), h = hopTo(fen, g.sans[i], false); if (!h) break; s.n++; const x = step(s, h); x.n++; alone = x.lines.length || seen.get(roads[j][i])! > 1 ? 0 : alone + 1; fen = h.fen; } at(fen); });
  atlases.set(id, A); return A;
}
/** Pendant que tu regardes la liste, on calcule d'avance les coups des ouvertures affichées, par tranches de quelques millisecondes : la page s'ouvre alors tout de suite. */
export function warmLiving(root: HTMLElement, list: { ids: string[]; games: Game[] }[]): void {
  const idle = (f: () => void) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => f(), { timeout: 1500 }); else setTimeout(f, 60); };
  const work = (function* () { for (const { ids, games } of list) { for (const l of openingLines(ids)) { let fen = START; for (const mv of BR[l.line].br.moves) { const h = hopTo(fen, mv.uci, true); if (!h) break; fen = h.fen; yield; } }
    for (const g of games) { let fen = START; for (const m of g.sans.slice(0, 16)) { const h = hopTo(fen, m, false); if (!h) break; fen = h.fen; yield; } } } })();
  const mark = root.firstElementChild, slice = () => { if (!mark?.isConnected) return; const t = performance.now(); while (performance.now() - t < 6) if (work.next().done) return; idle(slice); };
  settled(() => idle(slice));
}
/** Un nom qui ne fait que répéter l'ouverture ou le coup ne dit rien : on s'en passe. */
const clean = (n: string) => { const q = /^\d+\S* \(.*'([^']+)'\)$/.exec(n); return q ? `Variante ${q[1]}` : n; };
const num = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}${san}`;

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

  root.innerHTML = `<div class="lv-b"><div id="board"></div></div><div class="lv-s">${o.info ? `<div class="lv-i">${o.info}</div>` : ''}<div class="lv-h" id="lvh" aria-live="polite"></div><div id="lvr"></div></div><div class="cdock" id="lvd"></div>`;
  const board = new Board($('#board', root), { movable: () => busy ? null : game().turn() === him ? him : null, onMove: m => go(uciOf(m)) });
  /** Le nom d'un coup : celui de sa variante s'il en ouvre une seule, sinon la ligne quand il n'en reste qu'une. */
  const nameOf = (r: Reply): string => { const ch = new Set(r.lines.map(l => BR[l.line].br.ch ?? '')); if (r.lines.length === 1) { const n = lineTitle(BR[r.lines[0].line].br.titre); return n === o.title ? '' : n; } if (ch.size !== 1) return '';
    const all = new Set(replies(game()).flatMap(x => x.lines.map(l => BR[l.line].br.ch ?? ''))); if (all.size === 1) return ''; if (filOf(o.ids)) return [...ch][0].split(' : ')[1] ?? ''; const c = chapParts([...ch][0]).idea.replace(/^…\S+, /, '').replace(/ : \d+[.…]\S+$/, ''); return c.charAt(0).toUpperCase() + c.slice(1); };
  const known = (ls: OpeningLine[]) => ls.filter(l => lineStatus(l) !== 'new').length;

  /** Une réponse absente de ce cours peut être une autre de tes ouvertures : on la nomme, et la toucher y mène. */
  const elsewhere = (g: Chess, uci: string) => { const x = new Chess(g.fen()); if (!tryMove(x, uciToObj(uci))) return null; const s = courseAt(o.side, x.fen()); return s && !o.ids.includes(s) ? o.other(s) : null; };

  function draw() {
    const g = game(), R = replies(g), n = R.reduce((a, r) => a + r.n, 0), here = R.flatMap(r => r.lines), shown = R.filter((r, i) => r.lines.length || (r.n > 1 && i < SHOW) || R.length === 1), last = moves.length ? g.history({ verbose: true }).slice(-1)[0] : null;
    const back = stops.length > 1 ? `<button type="button" class="iconbtn lv-back" id="lvb" aria-label="Revenir au coup d'avant">${icon('back')}</button>` : '';
    $('#lvh', root).innerHTML = `${back}<h2>${last ? `Après ${rich(num(moves.length - 1, last.san))}` : 'Au premier coup'}${R.length ? ', il joue' : ''}</h2>${n ? `<small>${plural(n, 'partie')}</small>` : ''}`;
    $('#lvr', root).innerHTML = R.length ? shown.map(r => { const k = known(r.lines), t = r.lines.length, el = t ? null : elsewhere(g, r.uci), nm = el ? el.name : clean(nameOf(r));
      const did = !t ? '' : t === 1 ? k ? 'Apprise' : 'À apprendre' : k === t ? `${t} lignes apprises` : k ? `${k} sur ${t} lignes apprises` : `${t} lignes à apprendre`;
      return `<button type="button" class="lv-r${t || el ? '' : ' out'}" ${el ? `data-o="${el.url}"` : `data-u="${r.uci}"`}><b class="lv-m">${rich(num(moves.length, r.san))}</b><span class="lv-n">${nm ? `<span>${tight(esc(nm))}</span>` : ''}<small>${did || (el ? 'Une autre de tes ouvertures' : 'Pas dans ton cours')}</small></span><span class="lv-c">${r.n ? `${r.n} fois` : 'jamais vu'}</span></button>`; }).join('')
      : `<p class="lv-end">${here.length ? '' : 'Fin de ce que ton cours prévoit ici.'}</p>`;
    // apprendre là où tu es : la première ligne pas encore sue parmi celles qui passent par ici, la plus rencontrée d'abord
    const lines = here.length ? here : linesHere(), redo = !root.classList.contains('moved') && o.fix || null, l = redo ?? lines.find(x => lineStatus(x) === 'new') ?? lines.find(x => lineStatus(x) === 'due') ?? lines[0], s = l && lineStatus(l);
    $('#lvd', root).innerHTML = `<a class="btn cside" href="${o.play}">${icon('rook')}Jouer</a>${l ? `<a class="btn pri cgo" href="#/seance?l=${l.line}&r=${o.back}"><b>${redo ? 'Revoir le début' : s === 'new' ? 'Apprendre' : 'Réviser'}</b><small>${esc(lineTitle(BR[l.line].br.titre))}</small></a>` : ''}`;
  }
  /** Les lignes du cours qui sont passées par le dernier coup, quand il n'y a plus de suite. */
  const linesHere = () => { const g = game(moves.length - 1); return moves.length ? spot(g)?.next.get(moves[moves.length - 1])?.lines ?? [] : []; };
  const show = (anim: boolean) => { const g = game(), h = g.history({ verbose: true }); board.set(g, o.side, h[h.length - 1] ?? null, anim); };
  function go(u: string) {
    if (busy) return; busy = true; root.classList.add('moved'); moves.push(u); show(true);
    const g = game(), m = mine(g), done = () => { busy = false; stops.push(moves.length); keep(); draw(); };
    if (!m || g.turn() !== o.side) { later(calm() ? 0 : 180, done); return; }
    later(calm() ? 0 : 380, () => { moves.push(m); show(true); later(calm() ? 0 : 180, done); });
  }
  const back = () => { if (busy || stops.length < 2) return; stops.pop(); moves = moves.slice(0, stops[stops.length - 1]); keep(); show(false); draw(); };
  root.addEventListener('click', e => { const t = e.target as Element; if (t.closest('#lvb')) return back(); const w = t.closest<HTMLElement>('[data-o]'); if (w?.dataset.o) { location.hash = w.dataset.o; return; } const x = t.closest<HTMLElement>('[data-u]'); if (x?.dataset.u) go(x.dataset.u); });
  // la page arrive entière : la position et la liste sont là dès la transition, rien ne se remplit après coup
  show(false); draw();
  return () => { timers.forEach(clearTimeout); board.destroy(); };
}
