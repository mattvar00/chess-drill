/**
 * Le bot : trois parties courtes contre mes bêtes noires (core/bete.ts), depuis le coup 1. Il joue les coups que mes vrais adversaires
 * m'ont joués, ceux qui m'ont fait mal d'abord ; hors de mes parties, il joue comme quelqu'un de mon niveau. Une vraie erreur arrête la
 * partie tout de suite : ce qu'elle coûte, pourquoi, et je reprends mon coup. Après 12 coups, mes chances, comparées à d'habitude.
 */
import { buildFault, type RawEval } from '../core/analysis';
import { lastNote, numbered, spotName, spots, theirMoves, type Spot } from '../core/bete';
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { OUT } from '../core/early';
import { whyBad, whyGood } from '../core/explique';
import { reasonOf } from '../core/reason';
import { ecoName } from '../core/review';
import { winPct } from '../core/winpct';
import { mainEngine, type EngineResult } from '../engine/stockfish';
import { maiaLoad } from '../engine/maia';
import { Board, miniBoard } from '../ui/board';
import { coachSay, coachUnderBoard, type Mood } from '../ui/coach';
import { $, esc, plural } from '../ui/dom';
import { SFX } from '../ui/sound';
import { levelMove } from './arena';
import { myElo } from './loop';
import { BOOK, markActive, save, store } from './store';

const ROUND = 3, KEEP = 120, DEPTH = 13, TIME = 450;
/** À partir de cette perte (points de chances), le bot s'arrête et montre. */
const STOP = 12;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const games = () => store.games.filter(g => !store.state.ignored[g.id]);
/** Son nom courant, sinon celui que Chess.com donne le plus souvent à ces parties, sinon ses coups. */
const nameOf = (s: Spot) => { const has = new Set(s.games), m = new Map<string, number>(); if (!spotName(s.sans)) for (const g of store.games) if (has.has(g.id)) { const t = ecoName(g.eco); if (t) m.set(t, (m.get(t) ?? 0) + 1); } return spotName(s.sans) || [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || numbered(s.sans); };
export const botUrl = (back: string) => `#/bot?r=${encodeURIComponent(back)}`;

/** La carte qui lance une session : contre quoi, et ce que ça donne d'habitude. Vide tant qu'aucun début ne sort du lot. */
export function botCard(back: string): string {
  const L = spots(games(), store.state.bot).slice(0, ROUND); if (!L.length) return '';
  return `<section class="surf dcard bot"><h2>Tes bêtes noires</h2>${L.map(s => `<div class="bt-r"><span><b>${esc(nameOf(s))}</b><small>${plural(s.n, 'partie')} avec les ${s.side === 'w' ? 'Blancs' : 'Noirs'}</small></span><em>${s.score} %<small>des points</small></em></div>`).join('')}<a class="btn pri block" href="${botUrl(back)}">Les affronter</a></section>`;
}

/** La même chose en une ligne, pour l'accueil. */
export function botRow(back: string, line: (href: string, board: string, title: string, sub: string) => string): string {
  const L = spots(games(), store.state.bot).slice(0, ROUND); if (!L.length) return ''; const c = new Chess(); for (const s of L[0].sans) tryMove(c, s);
  return line(botUrl(back), miniBoard(c, L[0].side), 'Affronte tes bêtes noires', L.map(s => esc(nameOf(s))).join(', '));
}
interface Done { s: Spot; w: number; redo: number; note: string }
export function mountBot(root: HTMLElement, back: string, head: (t: string, sub: string) => void): () => void {
  const set = spots(games(), store.state.bot).slice(0, ROUND), out: Done[] = []; let dead = false, k = 0;
  if (!set.length) { root.innerHTML = `<section class="empty"><p>Il faut une vingtaine de rapides analysées pour trouver tes bêtes noires.</p><a class="btn pri block" href="${back}">Retour</a></section>`; return () => { /* rien à nettoyer */ }; }
  root.innerHTML = '<div class="trainer cours"><div class="tboard"><div id="board"></div></div><div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div id="botEnd"></div><div class="actions" id="actions"></div></div></div></div>';
  coachUnderBoard($('.trainer', root), $('#coach', root));
  const coach = $('#coach', root), acts = $('#actions', root), end = $('#botEnd', root), T = $('.trainer', root), level = myElo();
  const say = (mood: Mood, lead: string, text = '') => { coach.innerHTML = coachSay(mood, `<p class="lead">${lead}</p>${text ? `<p class="why">${text}</p>` : ''}`); };
  const buttons = (html: string, on: Record<string, () => void> = {}) => { acts.className = 'actions'; acts.innerHTML = html; for (const id in on) acts.querySelector('#' + id)?.addEventListener('click', on[id]); };

  let S = set[0], game = new Chess(), last: Move | null = null, ucis: string[] = [], evs: Promise<EngineResult | null>[] = [], busy = true, redo = 0, tries = 0, turn = 0, best: string | null = null, met = false, note = '', hello = '', cost = 0;
  const board = new Board($('#board', root), { movable: () => (busy ? null : S.side), onMove: m => { void mine(m); } });
  const read = (fen: string) => mainEngine().then(e => e.eval(fen, DEPTH, TIME, 1)).catch(() => null);
  const paint = (anim = false) => board.set(game, S.side, last, anim), n = () => game.history().length;
  const chances = (e: EngineResult | null, over = game) => { if (over.isGameOver()) return over.isCheckmate() ? (over.turn() === S.side ? 0 : 100) : 50; if (!e) return null; const w = winPct(e.cp, e.mate); return S.side === 'w' ? w : 100 - w; };
  const raw = (e: EngineResult): RawEval => ({ cp: e.cp, mate: e.mate, best: e.best, pv: e.pv.length ? e.pv : [e.best].filter((u): u is string => !!u) });
  const num = (i: number, san: string) => esc(`${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}${san}`);
  const title = () => head(nameOf(S), `Partie ${k + 1} sur ${set.length}, coup ${Math.min(OUT / 2, Math.floor(n() / 2) + 1)} sur ${OUT / 2}`);
  void maiaLoad().catch(() => { /* le moteur prendra le relais */ });

  function begin(): void {
    S = set[k]; game = new Chess(); last = null; ucis = []; redo = tries = cost = 0; met = false; note = ''; turn++; end.innerHTML = ''; T.classList.remove('fin'); evs = [read(game.fen())]; buttons(''); paint(); title();
    hello = lastNote(store.state.bot ?? [], S.key) ? `La dernière fois : ${esc(lastNote(store.state.bot ?? [], S.key))}` : `${S.n} parties, ${S.score} % des points. Il joue ce qu'on t'y a joué.`; say('idle', esc(nameOf(S)), hello);
    if (S.side === 'w') busy = false; else void his(900);
  }
  /** Son coup : la route de la bête noire tant que j'y suis, puis ce que mes adversaires ont joué là, puis un joueur de mon niveau. */
  async function his(ms = 260): Promise<void> {
    busy = true; const my = turn, h = game.history(), i = h.length; await wait(ms); if (dead || my !== turn) return;
    let san = h.every((m, j) => S.sans[j] === m) && i < S.sans.length ? S.sans[i] : '', note = '';
    if (!san) { const L = theirMoves(games(), S.side, h), t = L.reduce((a, m) => a + m.w, 0); let x = Math.random() * t; for (const m of L) { x -= m.w; if (x <= 0) { san = m.san; note = m.n > 1 ? `Joué ${m.n} fois contre toi.` : 'Déjà joué contre toi.'; break; } } }
    let m = san ? tryMove(game, san) : null;
    if (!m) { const r = await levelMove(game, ucis, level); if (dead || my !== turn) return; m = r ? tryMove(game, uciToObj(r.uci)) : null; note = r?.note ?? ''; }
    if (!m) { say('oops', 'Le moteur ne répond pas', 'Réessaie dans un instant : il se charge la première fois.'); buttons('<button class="btn" id="bRe">Réessayer</button>', { bRe: () => void his(0) }); return; }
    ucis.push(uciOf(m)); last = m; evs.push(read(game.fen())); paint(true); if (n() === S.sans.length && game.history().every((x, j) => S.sans[j] === x)) met = true;
    say('idle', `${num(n() - 1, m.san)}`, n() === 1 ? hello : met && n() === S.sans.length ? "C'est ici que ça se complique d'habitude." : note);
    if (game.isGameOver() || n() >= OUT) return finish();
    busy = false; tries = 0; best = null; title();
  }
  async function mine(x: Move): Promise<void> {
    if (busy) return; busy = true; const my = turn, before = game.fen(), i = n(), sent = tryMove(game, { from: x.from, to: x.to, promotion: x.promotion ?? 'q' }); if (!sent) { busy = false; return; }
    const prev = last; last = sent; paint(true); const p0 = evs[evs.length - 1], p1 = read(game.fen());
    const [a, b] = await Promise.all([p0, p1]); if (dead || my !== turn) return;
    const wb = chances(a, new Chess(before)), wa = chances(b);
    if (a && b && wb != null && wa != null && wb - wa >= STOP) return stop(sent, i, before, prev, a, b, wb, wa);
    ucis.push(uciOf(sent)); evs.push(p1); if (tries) { board.cheer(sent.to); }
    if (game.isGameOver() || n() >= OUT) return finish();
    void his(tries ? 700 : 200);
  }
  /** Une vraie erreur : ce qu'elle coûte et pourquoi, puis je rejoue. À la troisième, la flèche montre le coup. */
  function stop(sent: Move, i: number, fen: string, prev: Move | null, a: EngineResult, b: EngineResult, wb: number, wa: number): void {
    if (!tries) redo++; tries++; best = a.best; const cls = wb - wa >= 20 ? 'blunder' : 'mistake';
    board.mark({ sq: sent.to, text: cls === 'blunder' ? '??' : '?', cls, label: cls === 'blunder' ? 'Gaffe' : 'Erreur' }); SFX.bad();
    const f = buildFault({ id: 'bot', sans: [...game.history()], opp: 'Le bot', t: 0, res: 'L' }, i, fen, sent, raw(a), raw(b), wb, wa, prev), R = f ? reasonOf(f) : null, L = b.pv.length ? b.pv : [b.best].filter((u): u is string => !!u), G = best ? whyGood(f, fen, best, L, BOOK[S.side]) : null, why = whyBad(f, fen, sent.san, L) || (f?.played.refut ? `Il répond ${f.played.refut.split(/\s+/)[0].replace(/^\d+\.+/, '')}.` : '');
    // la leçon de la partie : le bon coup de ma plus grosse erreur, gardée pour la prochaine fois
    if (G && wb - wa > cost) { cost = wb - wa; const at = `${Math.floor(i / 2) + 1}${i % 2 ? '' : '.'}`; note = G.text.replace(/^…/, '').startsWith(G.san) ? `${at}${G.text}` : `${at}${i % 2 ? '…' : ''}${G.san}${G.text ? `. ${G.text}` : ''}`; }
    say('oops', `${num(i, sent.san)} : de ${Math.round(wb)} à ${Math.round(wa)} %`, esc(why));
    const again = (show: boolean) => { game = new Chess(); for (const u of ucis) tryMove(game, uciToObj(u)); last = prev; paint(); busy = false;
      if (show) { buttons(''); if (G) { board.demo(G.uci.slice(0, 2), G.uci.slice(2, 4)); say('talk', num(i, G.san), esc(G.text || 'Le plus sûr ici.')); } }
      else { say('talk', 'Trouve mieux', `Pas ${esc(sent.san)}. ${tries > 1 ? 'Échecs, prises, menaces.' : 'Que veut-il faire ?'}`); buttons('<button class="btn" id="bSol">Voir le coup</button>', { bSol: () => again(true) }); } };
    const see = async () => { const L = (R?.youLine ?? f?.played.refut.split(/\s+/).map(t => t.replace(/^\d+\.+/, '')).filter(Boolean) ?? []).slice(1, 5), c = new Chess(game.fen()), my = turn; buttons(''); for (const s of L) { await wait(650); const m = dead || my !== turn ? null : tryMove(c, s); if (!m) break; board.set(c, S.side, m, true); } await wait(500); if (!dead && my === turn) two(false); };
    const two = (line: boolean) => { buttons(`${line ? `<button class="btn" id="bSee">Montre-moi</button>` : ''}<button class="btn pri" id="bBack">Reprendre mon coup</button>`, { bSee: () => void see(), bBack: () => again(tries >= 3) }); if (line) acts.className = 'actions tduo'; };
    two(true);
  }
  async function finish(): Promise<void> {
    busy = true; const my = turn; head(nameOf(S), `Partie ${k + 1} sur ${set.length}`); buttons(''); const e = await evs[evs.length - 1]; if (dead || my !== turn) return;
    const w = Math.round(chances(e) ?? 50); out.push({ s: S, w, redo, note });
    if (met) store.state.bot = [{ t: Date.now(), key: S.key, w, redo, ...(note ? { note } : {}) }, ...(store.state.bot ?? [])].slice(0, KEEP); save(); markActive();
    const good = w >= 50; if (good) SFX.done(); k++;
    say(good ? 'happy' : 'talk', `${w} % pour toi`, `D'habitude ici, tu es à ${S.exit} %.${redo ? ` ${plural(redo, 'coup repris', 'coups repris')}.` : ' Sans rien reprendre.'}`);
    buttons(`<button class="btn pri block" id="bNext">${k < set.length ? `Suivante : ${esc(nameOf(set[k]))}` : 'Voir le résultat'}</button>`, { bNext: () => (k < set.length ? begin() : recap()) });
  }
  /** Le résultat : pour chaque bête noire, d'habitude et aujourd'hui, sur la même barre. */
  function recap(): void {
    const ok = out.filter(d => d.w >= 50).length; head('Le résultat', ''); board.destroy();
    root.innerHTML = `<div class="endwrap"><section class="endcard botend"><h1>${ok === out.length ? `Tes ${out.length} bêtes noires tenues` : ok ? `${ok} bête${ok > 1 ? 's' : ''} noire${ok > 1 ? 's' : ''} tenue${ok > 1 ? 's' : ''} sur ${out.length}` : 'Elles tiennent encore'}</h1>
      <div class="bt-l">${out.map(d => `<div class="bt-e"><b>${esc(nameOf(d.s))}</b><em class="${d.w >= 50 ? 'ok' : 'bad'}">${d.w} %</em><span class="bt-b"><i class="${d.w >= 50 ? 'ok' : 'bad'}" style="width:${d.w}%"></i><u style="left:${d.s.exit}%"></u></span><small>${d.redo ? plural(d.redo, 'coup repris', 'coups repris') : 'Rien repris'}</small><small>d'habitude ${d.s.exit} %</small>${d.note ? `<p>${esc(d.note)}</p>` : ''}</div>`).join('')}</div>
      <div class="row"><button class="btn pri" id="bMore">Trois autres</button><a class="btn" href="${back}">Terminer</a></div></section></div>`;
    SFX.recap(out.map(d => d.w >= 50)); $('#bMore', root).addEventListener('click', () => { stopAll(); stopAll = mountBot(root, back, head); });
  }
  let stopAll = () => { dead = true; try { board.destroy(); } catch { /* déjà fait */ } };
  $('#board', root).classList.add('mine'); begin();
  return () => stopAll();
}
