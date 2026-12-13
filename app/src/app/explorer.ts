/**
 * Explorateur de variantes : on part d'une position, on parcourt des lignes toutes faites (meilleure suite, réfutation,
 * suite de la partie) ou on joue librement, et Stockfish (dans le navigateur) évalue chaque position atteinte.
 * Il prend la main sur un échiquier existant : l'écran qui l'ouvre lui délègue movable() et onMove().
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { winPct } from '../core/winpct';
import type { Color } from '../core/types';
import { mainEngine } from '../engine/stockfish';
import { Board } from '../ui/board';
import { esc, icon, plural } from '../ui/dom';
import { linesThrough } from '../core/path';
import { lineName, typeLabel } from '../core/names';
import { REP } from './store';
import { lineUrl } from './session';

export interface ExplorerLine { label: string; sans: string[] }
export interface Explorer { movable(): Color | null; onMove(m: Move): void; destroy(): void; /** Redessine la position affichée. */ refresh(): void }

/** Lignes en notation « 20...Rxc4 21.Nd7 » → coups seuls. */
export const sanTokens = (line: string) => line.split(/\s+/).map(t => t.replace(/^\d+\.(\.\.)?|^\d+…/, '')).filter(t => t && t !== '…');

/**
 * `free` : pas de camp imposé (on cherche une position) ; retourner l'échiquier change alors aussi le camp dont on lit les chances.
 * `moves` : des coups déjà joués à l'ouverture ; `onFlip` : prévenu quand l'échiquier est retourné.
 */
export function createExplorer(board: Board, el: HTMLElement, o: { fen: string; orient: Color; lines: ExplorerLine[]; close: () => void; onPath?: (sans: string[]) => void; start?: number; free?: boolean; moves?: string[]; onFlip?: (c: Color) => void }): Explorer {
  const startNo = parseInt(o.fen.split(' ')[5]) || 1, startW = o.fen.split(' ')[1] === 'w';
  // chaque ligne est rejouée une fois pour ne garder que les coups légaux
  const lines = o.lines.map(l => { const g = new Chess(o.fen), moves: Move[] = []; for (const s of l.sans) { const m = tryMove(g, s); if (!m) break; moves.push(m); } return { label: l.label, moves }; }).filter(l => l.moves.length);
  // `start` : on ouvre sur la première ligne, déjà avancée de `start` coups ; on peut donc revenir en arrière jusqu'au premier coup
  let path: Move[] = o.start != null && lines[0] ? lines[0].moves.slice() : [], cur = Math.min(o.start ?? 0, path.length), closed = false, ticket = 0, timer: ReturnType<typeof setTimeout> | undefined;
  if (o.moves?.length) { const g = new Chess(o.fen); path = []; for (const s of o.moves) { const m = tryMove(g, s); if (!m) break; path.push(m); } cur = path.length; }
  // `view` : le côté de l'échiquier en bas ; `me` : le camp dont on lit les chances
  let view: Color = o.orient, me: Color = o.orient;
  const label = (k: number) => { const ply = k + (startW ? 0 : 1); return `${startNo + Math.floor(ply / 2)}${ply % 2 ? '…' : '.'}`; };
  const fmt = (moves: Move[], from = 0, cls = (_k: number) => '') => moves.map((m, k) => { const ply = from + k; const showNo = ply === from || (ply + (startW ? 0 : 1)) % 2 === 0;
    return `${showNo ? `<span class="n">${label(ply)}</span>` : ''}<span class="m${cls(k)}" data-k="${k}">${esc(m.san)}</span>`; }).join(' ');

  // les flèches d'abord : elles restent collées sous l'échiquier, quoi qui s'affiche en dessous
  el.innerHTML = `<div class="explorer">
    <div class="explnav five">${[['first', 'Position de départ', 'first'], ['prev', 'Coup précédent', 'back'], ['next', 'Coup suivant', 'chev'], ['last', 'Dernier coup', 'last'], ['flip', "Retourner l'échiquier", 'flip']].map(([to, l, ic]) => `<button class="btn" data-x="${to}" aria-label="${l}">${icon(ic)}</button>`).join('')}</div>
    <div class="xextra" id="xExtra"></div>
    <div class="xhead"><b>Explorateur</b><span class="ev" id="xEval"></span><button class="iconbtn xclose" id="xClose" aria-label="Fermer l'explorateur">${icon('close')}</button></div>
    <div class="xbar${me === 'b' ? ' b' : ''}" role="img" aria-label="Tes chances de gain"><b id="xBar" style="width:50%"></b></div>
    <p class="xeng" id="xEngine"></p>
    <p class="hint">Reviens en arrière avec les flèches, joue tes propres coups sur l'échiquier, ou touche un coup d'une variante.</p>
    <div class="xlines">${lines.map((l, j) => `<div class="xline" data-j="${j}"><p class="flabel">${esc(l.label)}</p><p class="moves">${fmt(l.moves)}</p></div>`).join('')}
      <div class="xline" id="xMine" hidden><p class="flabel">Ta variante</p><p class="moves" id="xMineMoves"></p></div></div></div>`;
  const evalEl = el.querySelector<HTMLElement>('#xEval')!, engEl = el.querySelector<HTMLElement>('#xEngine')!;

  const isLine = (j: number) => lines[j].moves.length >= cur && path.slice(0, cur).every((m, k) => uciOf(m) === uciOf(lines[j].moves[k]));
  /** Position affichée : la position de départ, puis les coups du chemin jusqu'au curseur. */
  const pos = () => { const g = new Chess(o.fen); for (const m of path.slice(0, cur)) tryMove(g, m.san); return g; };
  function draw(animate = false) {
    const g = pos();
    board.set(g, view, cur ? path[cur - 1] : null, animate);
    el.querySelectorAll<HTMLElement>('.xline[data-j]').forEach(x => { const j = +x.dataset.j!, on = isLine(j) && cur > 0;
      x.querySelectorAll<HTMLElement>('.m').forEach(s => s.classList.toggle('cur', on && +s.dataset.k! === cur - 1)); });
    const free = !lines.some((_, j) => isLine(j) && lines[j].moves.length >= path.length && path.every((m, k) => uciOf(m) === uciOf(lines[j].moves[k])));
    const mine = el.querySelector<HTMLElement>('#xMine')!; mine.hidden = !free || !path.length;
    if (free) el.querySelector('#xMineMoves')!.innerHTML = fmt(path, 0, k => (k === cur - 1 ? ' cur' : ''));
    o.onPath?.(path.slice(0, cur).map(m => m.san));
    analyse(g);
  }
  /** Évaluation de la position affichée, après une courte pause (les clics rapides n'en lancent qu'une). */
  function analyse(g: Chess) {
    clearTimeout(timer); const my = ++ticket; evalEl.textContent = '';
    if (g.isGameOver()) { engEl.textContent = g.isCheckmate() ? 'Échec et mat.' : 'Partie nulle.'; return; }
    engEl.textContent = 'Le moteur réfléchit…';
    const fen = g.fen(); let shown = 0, lastBest = '';
    // Le résultat s'affiche dès la première profondeur, puis s'affine : pas d'attente avant de voir une évaluation.
    const show = (e: { cp: number | null; mate: number | null; best: string | null; pv: string[] }) => {
      if (closed || my !== ticket) return;
      const sign = me === 'w' ? 1 : -1, w = winPct(e.cp, e.mate), mine = Math.round(me === 'w' ? w : 100 - w), cp = (e.cp ?? 0) * sign, mate = e.mate == null ? null : e.mate * sign;
      evalEl.textContent = mate != null ? (mate > 0 ? `Mat en ${mate}` : `Mat en ${-mate} contre toi`) : `${cp >= 0 ? '+' : '−'}${Math.abs(cp / 100).toFixed(1)}`;
      el.querySelector<HTMLElement>('#xBar')!.style.width = mine + '%';
      const t = new Chess(fen), sans: string[] = []; for (const u of e.pv.slice(0, 6)) { const m = tryMove(t, uciToObj(u)); if (!m) break; sans.push(m.san); }
      engEl.innerHTML = `<span class="xodds"><b>${mine} %</b> de chances pour toi</span>${sans.length ? `<span>Meilleur coup <b>${esc(sans[0])}</b>${sans.length > 1 ? `, puis ${esc(sans.slice(1).join(' '))}` : ''}</span>` : ''}`;
      if (e.best && e.best !== lastBest) { lastBest = e.best; board.overlay({ arrows: [{ from: e.best.slice(0, 2), to: e.best.slice(2, 4), cls: 'engine' }] }); }
    };
    timer = setTimeout(async () => {
      try {
        const eng = await mainEngine(); eng.stop();   // la recherche de la position précédente s'arrête tout de suite
        const e = await eng.eval(fen, 22, 2500, 1, r => { const now = Date.now(); if (r.depth >= 6 && now - shown > 150) { shown = now; show(r); } });
        show(e);
      } catch { if (!closed && my === ticket) engEl.textContent = "Le moteur n'a pas pu démarrer. Recharge la page pour réessayer."; }
    }, 120);
  }
  const to = (k: number, animate = false) => { cur = Math.max(0, Math.min(path.length, k)); draw(animate); };
  el.querySelector('.explnav')!.addEventListener('click', e => { const x = (e.target as HTMLElement).closest<HTMLElement>('[data-x]')?.dataset.x; if (!x) return;
    if (x === 'flip') { view = view === 'w' ? 'b' : 'w'; if (o.free) { me = view; el.querySelector('.xbar')!.classList.toggle('b', me === 'b'); } o.onFlip?.(view); return draw(); }
    x === 'first' ? to(0) : x === 'last' ? to(path.length) : to(cur + (x === 'next' ? 1 : -1), x === 'next'); });
  el.querySelectorAll<HTMLElement>('.xline[data-j]').forEach(x => x.addEventListener('click', e => { const k = (e.target as HTMLElement).closest<HTMLElement>('.m')?.dataset.k; if (k == null) return;
    path = lines[+x.dataset.j!].moves.slice(); to(+k + 1); }));
  el.querySelector('#xMineMoves')!.addEventListener('click', e => { const k = (e.target as HTMLElement).closest<HTMLElement>('.m')?.dataset.k; if (k != null) to(+k + 1); });
  el.querySelector<HTMLButtonElement>('#xClose')!.onclick = () => o.close();
  const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') to(cur + 1, true); if (e.key === 'ArrowLeft') to(cur - 1); };
  document.addEventListener('keydown', onKey);
  draw();
  return {
    movable: () => (closed ? null : pos().turn()),
    onMove: m => { path = [...path.slice(0, cur), m]; to(cur + 1, true); },
    destroy: () => { closed = true; clearTimeout(timer); document.removeEventListener('keydown', onKey); },
    refresh: () => draw(),
  };
}

/* ---------- bouton de la barre du haut : le même sur tous les écrans où il y a une position ---------- */
type ToolState = 'hidden' | 'locked' | 'ready' | 'on';
let tool: { el: HTMLButtonElement; state: ToolState; why: string; toggle: (() => void) | null } | null = null;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function toast(msg: string) {
  let t = document.getElementById('toast'); if (!t) { t = document.createElement('p'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t!.hidden = true; }, 2600);
}
/** À appeler une fois, avec le bouton de la barre du haut. */
export function mountTool(el: HTMLButtonElement) {
  tool = { el, state: 'hidden', why: '', toggle: null };
  el.addEventListener('click', () => { if (!tool) return; if (tool.state === 'locked') toast(tool.why); else tool.toggle?.(); });
}
export function setTool(state: ToolState, toggle: (() => void) | null = null, why = '') {
  if (!tool) return; Object.assign(tool, { state, toggle, why });
  tool.el.hidden = state === 'hidden'; tool.el.setAttribute('aria-pressed', String(state === 'on'));
  tool.el.setAttribute('aria-disabled', String(state === 'locked')); tool.el.title = state === 'locked' ? why : state === 'on' ? "Fermer l'explorateur" : 'Explorer les variantes';
  tool.el.setAttribute('aria-label', tool.el.title);
}

export type ExplorerOpts = Omit<Parameters<typeof createExplorer>[2], 'close'>;
/**
 * L'explorateur d'un écran : il s'ouvre à la place du panneau `main` (dans `panel`) par le bouton de la barre du haut,
 * et se referme par ce même bouton ou par la croix. `opts()` donne la position du moment ; `onClose` remet l'écran en état.
 */
export function explorerSlot(board: Board, main: () => HTMLElement, panel: () => HTMLElement, opts: () => ExplorerOpts, onClose: () => void) {
  let x: Explorer | null = null;
  const close = () => { if (!x) return; x.destroy(); x = null; const p = panel(); p.hidden = true; p.innerHTML = ''; main().hidden = false; onClose(); setTool('ready', open); };
  const open = () => { const p = panel(); main().hidden = true; p.hidden = false;
    x = createExplorer(board, p, { ...opts(), close }); setTool('on', close);
    if (p.getBoundingClientRect().top < 0) p.scrollIntoView({ block: 'start' }); };
  return {
    /** Indique si l'explorateur est proposé maintenant, et sinon pourquoi. */
    available(on: boolean, why = '') { if (x && !on) close(); if (!x) setTool(on ? 'ready' : 'locked', on ? open : null, why); },
    active: () => x,
    close,
    destroy() { x?.destroy(); x = null; setTool('hidden'); },
  };
}

/** Explorateur libre, depuis la position de départ : un échiquier, tes coups, l'avis du moteur. */
/** Avec `rep` : sous l'explorateur, tes lignes du répertoire qui passent par la position jouée (chercher une ligne en jouant ses coups). */
export function mountFreeExplorer(root: HTMLElement, back: string, rep = false, fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', orient: Color = 'w', moves: string[] = []): () => void {
  root.innerHTML = '<div class="trainer"><div class="tboard"><div id="board"></div></div><div class="tside"><div id="xp"></div></div></div>';
  // on cherche pour un camp : le dernier côté choisi est gardé, et les coups joués restent dans l'adresse (on y revient après avoir ouvert une ligne)
  const KEY = 'cd_x_side', saved = (() => { try { return localStorage.getItem(KEY); } catch { return null; } })();
  if (rep && (saved === 'w' || saved === 'b')) orient = saved;
  let x: Explorer | null = null, extra: HTMLElement | null = null;
  const onPath = rep ? (sans: string[]) => { if (!extra) return; extra.innerHTML = repLines(sans);
    try { history.replaceState(null, '', `#/rep/chercher${sans.length ? '?m=' + sans.map(encodeURIComponent).join(',') : ''}`); } catch { /* adresse inchangée */ } } : undefined;
  const board = new Board(root.querySelector<HTMLElement>('#board')!, { movable: () => x?.movable() ?? null, onMove: m => x?.onMove(m) });
  const xp = root.querySelector<HTMLElement>('#xp')!;
  x = createExplorer(board, xp, { fen, orient, lines: [], close: () => { location.hash = back; }, onPath, free: true, moves, onFlip: c => { if (rep) try { localStorage.setItem(KEY, c); } catch { /* pas de stockage */ } } });
  // les lignes trouvées s'affichent juste sous les flèches, avant l'avis du moteur
  if (rep) { extra = xp.querySelector<HTMLElement>('#xExtra'); extra?.classList.add('xrep'); x.refresh(); }
  return () => { x?.destroy(); board.destroy(); };
}

/** Tes lignes qui passent par ces coups : les prochains coups de ton répertoire, puis les lignes (au plus 8). */
function repLines(sans: string[]): string {
  const here = `?k=${sans.length}&r=${encodeURIComponent(`#/rep/chercher?m=${sans.map(encodeURIComponent).join(',')}`)}`;
  if (!sans.length) return '<p class="hint">Joue les premiers coups de la partie : tes lignes qui passent par la position s\'affichent ici.</p>';
  const { through, next } = linesThrough(REP.blocs, sans);
  if (!through.length) return '<p class="hint">Aucune ligne de ton répertoire ne passe par cette position.</p>';
  return `<p class="flabel">${plural(through.length, 'ligne de ton répertoire passe', 'lignes de ton répertoire passent')} par ici</p>
    ${next.length ? `<p class="xnext">Ensuite : ${next.slice(0, 4).map(([m, k]) => `<b>${esc(m)}</b> (${k})`).join(', ')}</p>` : ''}
    <div class="surf card list">${through.slice(0, 8).map(r => { const nm = lineName(r.br.titre);
      return `<a class="rowi" href="${lineUrl(r.br.id, 'explore')}${here}"><span class="body"><b>${r.br.type ? `<span class="ltype ${r.br.type}">${typeLabel(r.br.type)}</span>` : ''}${esc(nm.title)}</b><small>${esc(r.sys.titre)}, ${esc(r.bloc.titre.toLowerCase())}</small></span>${icon('chev', 'chev')}</a>`; }).join('')}</div>`;
}
