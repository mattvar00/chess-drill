/**
 * L'échiquier est le menu d'une ouverture.
 * Il s'ouvre sur la position où elle se sépare. Dessous, ce que tes adversaires y ont joué contre toi, le plus fréquent d'abord.
 * On touche un coup, ou on le joue sur l'échiquier : il se joue, ta réponse du cours suit, et la liste change. « Apprendre » suit
 * l'endroit où tu es. Rien n'est dessiné sur l'échiquier : une position se lit mieux nue.
 */
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { courseAt, openingLines, type OpeningLine } from '../core/trunk';
import { chapParts, lineTitle } from '../core/names';
import type { Color, Game } from '../core/types';
import { Board } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { BR } from './store';
import { lineStatus } from './trunk';

interface Reply { uci: string; san: string; /** Tes parties où il a joué ce coup. */ n: number; lines: OpeningLine[] }
interface Spot { fen: string; n: number; next: Map<string, { san: string; n: number; lines: OpeningLine[] }> }
export interface LivingOpts { ids: string[]; side: Color; games: Game[]; play: string; back: string; /** Le nom de l'ouverture. */ title: string; /** Le nom et la page de l'ouverture qui contient un cours. */ other: (sys: string) => { name: string; url: string } | null }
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

  root.innerHTML = `<div class="lv-b"><div id="board"></div></div><div class="lv-s"><div class="lv-h" id="lvh" aria-live="polite"></div><div id="lvr"></div></div><div class="cdock" id="lvd"></div>`;
  const board = new Board($('#board', root), { movable: () => busy ? null : game().turn() === him ? him : null, onMove: m => go(uciOf(m)) });
  /** Le nom d'un coup : celui de sa variante s'il en ouvre une seule, sinon la ligne quand il n'en reste qu'une. */
  const nameOf = (r: Reply): string => { const ch = new Set(r.lines.map(l => BR[l.line].br.ch ?? '')); if (r.lines.length === 1) { const n = lineTitle(BR[r.lines[0].line].br.titre); return n === o.title ? '' : n; } if (ch.size !== 1) return '';
    const all = new Set(replies(game()).flatMap(x => x.lines.map(l => BR[l.line].br.ch ?? ''))); if (all.size === 1) return ''; const c = chapParts([...ch][0]).idea.replace(/^…\S+, /, '').replace(/ : \d+[.…]\S+$/, ''); return c.charAt(0).toUpperCase() + c.slice(1); };
  const known = (ls: OpeningLine[]) => ls.filter(l => lineStatus(l) !== 'new').length;

  /** Une réponse absente de ce cours peut être une autre de tes ouvertures : on la nomme, et la toucher y mène. */
  const elsewhere = (g: Chess, uci: string) => { const x = new Chess(g.fen()); if (!tryMove(x, uciToObj(uci))) return null; const s = courseAt(o.side, x.fen()); return s && !o.ids.includes(s) ? o.other(s) : null; };

  function draw() {
    const g = game(), R = replies(g), n = R.reduce((a, r) => a + r.n, 0), here = R.flatMap(r => r.lines), shown = R.filter((r, i) => r.lines.length || (r.n > 1 && i < SHOW) || R.length === 1), last = moves.length ? g.history({ verbose: true }).slice(-1)[0] : null;
    const back = stops.length > 1 ? `<button type="button" class="iconbtn lv-back" id="lvb" aria-label="Revenir au coup d'avant">${icon('back')}</button>` : '';
    $('#lvh', root).innerHTML = `${back}<h2>${last ? `Après ${esc(num(moves.length - 1, last.san))}` : 'Au premier coup'}${R.length ? ', il joue' : ''}</h2>${n ? `<small>${plural(n, 'partie')}</small>` : ''}`;
    $('#lvr', root).innerHTML = R.length ? shown.map(r => { const k = known(r.lines), t = r.lines.length, el = t ? null : elsewhere(g, r.uci), nm = el ? el.name : clean(nameOf(r));
      const did = !t ? '' : t === 1 ? k ? 'Apprise' : 'À apprendre' : k === t ? `${t} lignes apprises` : k ? `${k} sur ${t} lignes apprises` : `${t} lignes à apprendre`;
      return `<button type="button" class="lv-r${t || el ? '' : ' out'}" ${el ? `data-o="${el.url}"` : `data-u="${r.uci}"`}><b class="lv-m">${esc(num(moves.length, r.san))}</b><span class="lv-n">${nm ? `<span>${esc(nm)}</span>` : ''}<small>${did || (el ? 'Une autre de tes ouvertures' : 'Pas dans ton cours')}</small></span><span class="lv-c">${r.n ? `${r.n} fois` : 'jamais vu'}</span></button>`; }).join('')
      : `<p class="lv-end">${here.length ? '' : 'Fin de ce que ton cours prévoit ici.'}</p>`;
    // apprendre là où tu es : la première ligne pas encore sue parmi celles qui passent par ici, la plus rencontrée d'abord
    const lines = here.length ? here : linesHere(), l = lines.find(x => lineStatus(x) === 'new') ?? lines.find(x => lineStatus(x) === 'due') ?? lines[0], s = l && lineStatus(l);
    $('#lvd', root).innerHTML = `<a class="btn cside" href="${o.play}">${icon('rook')}Jouer</a>${l ? `<a class="btn pri cgo" href="#/seance?l=${l.line}&r=${o.back}"><b>${s === 'new' ? 'Apprendre' : 'Réviser'}</b><small>${esc(lineTitle(BR[l.line].br.titre))}</small></a>` : ''}`;
  }
  /** Les lignes du cours qui sont passées par le dernier coup, quand il n'y a plus de suite. */
  const linesHere = () => { const g = game(moves.length - 1); return moves.length ? spot(g)?.next.get(moves[moves.length - 1])?.lines ?? [] : []; };
  const show = (anim: boolean) => { const g = game(), h = g.history({ verbose: true }); board.set(g, o.side, h[h.length - 1] ?? null, anim); };
  function go(u: string) {
    if (busy) return; busy = true; moves.push(u); show(true);
    const g = game(), m = mine(g), done = () => { busy = false; stops.push(moves.length); keep(); draw(); };
    if (!m || g.turn() !== o.side) { later(calm() ? 0 : 180, done); return; }
    later(calm() ? 0 : 380, () => { moves.push(m); show(true); later(calm() ? 0 : 180, done); });
  }
  const back = () => { if (busy || stops.length < 2) return; stops.pop(); moves = moves.slice(0, stops[stops.length - 1]); keep(); show(false); draw(); };
  root.addEventListener('click', e => { const t = e.target as Element; if (t.closest('#lvb')) return back(); const w = t.closest<HTMLElement>('[data-o]'); if (w?.dataset.o) { location.hash = w.dataset.o; return; } const x = t.closest<HTMLElement>('[data-u]'); if (x?.dataset.u) go(x.dataset.u); });
  // l'ouverture se joue une fois sous tes yeux, puis la liste arrive
  if (calm() || saved) { show(false); draw(); }
  else { const all = moves; moves = []; busy = true; board.set(game(), o.side); let i = 0; const next = () => { if (i >= all.length) { moves = all; busy = false; draw(); return; } moves = all.slice(0, ++i); const g = game(), h = g.history({ verbose: true }); board.set(g, o.side, h[h.length - 1], true, true); later(125, next); }; later(180, next); $('#lvh', root).innerHTML = '<h2>&nbsp;</h2>'; }
  return () => { timers.forEach(clearTimeout); board.destroy(); };
}
