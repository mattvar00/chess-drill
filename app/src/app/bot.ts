/**
 * Le bot : trois parties où il me torpille (core/torpille.ts), depuis le coup 1. Il suit la ligne la plus critique de mon cours, puis joue
 * le bon coup où un joueur de mon niveau se trompe le plus. Une vraie erreur arrête la partie : ce qu'elle coûte, pourquoi, et je reprends.
 * À la fin de chaque partie, l'analyse : la courbe, et les coups qui ont compté, à revoir sur l'échiquier.
 */
import { buildFault, type RawEval } from '../core/analysis';
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { whyBad, whyGood } from '../core/explique';
import { lineTitle } from '../core/names';
import { exitOf } from '../core/result';
import { lastNote, program, route, trap, type Family, type Target } from '../core/torpille';
import { taught } from '../core/trunk';
import { winPct } from '../core/winpct';
import { mainEngine, type EngineResult } from '../engine/stockfish';
import { maiaLoad, maiaMoves } from '../engine/maia';
import { Board, miniBoard } from '../ui/board';
import { coachSay, coachUnderBoard, type Mood } from '../ui/coach';
import { $, esc, icon, plural } from '../ui/dom';
import { SFX } from '../ui/sound';
import { CURVE_INK, curveOf } from './debrief';
import { myElo } from './loop';
import { familyNameOf, familySystems, openingOfGame } from './openings';
import { BOOK, BR, REP, markActive, save, store } from './store';

const ROUND = 3, KEEP = 120, DEPTH = 13, TIME = 420;
/** Une perte (points de chances) qui arrête la partie ; une plus petite, notée pour l'analyse ; la part de joueurs sous laquelle un coup est dit difficile. */
const STOP = 8, SLIP = 4, HARD = .45;
/** Après la fin de la ligne, il insiste encore quelques coups. Bornes de la partie, en demi-coups. */
const BEYOND = 8, SHORTEST = 24, LONGEST = 46;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const num = (i: number, san: string) => esc(`${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}${san}`);
/** « 3 joueurs de ton niveau sur 10 tiennent ici ». */
const people = (p: number, one: string, many: string, none: string) => { const k = Math.round(p * 10); return p < .07 ? `Presque personne ${none} à ton niveau` : `${Math.max(1, k)} joueur${k > 1 ? 's' : ''} de ton niveau sur 10 ${k > 1 ? many : one}`; };

/** Mes ouvertures, avec leurs cours, mes rapides et mes chances après 12 coups. */
function families(): Family[] {
  const by = new Map<string, number[]>(), n = new Map<string, number>();
  for (const g of store.games) { if (g.tc !== 'rapid' || store.state.ignored[g.id]) continue; const s = openingOfGame(g.id), k = s && familySystems(s)[0]?.id; if (!k) continue; n.set(k, (n.get(k) ?? 0) + 1); const e = exitOf(g); if (e != null) (by.get(k) ?? by.set(k, []).get(k)!).push(e); }
  return [...n].flatMap(([key, games]) => { const b = REP.blocs.find(b => b.systemes.some(s => s.id === key)); if (!b || b.id === 'plans') return []; const e = by.get(key) ?? [];
    return [{ key, name: familyNameOf(key), sys: familySystems(key).map(s => s.id), side: b.side, games, exit: e.length >= 3 ? Math.round(e.reduce((a, x) => a + x, 0) / e.length) : null }]; });
}
type Item = { fam: Family; target: Target };
let memo: { games: unknown; bot: unknown; day: number; out: Item[] } | null = null;
/** Le programme du moment, gardé tant que rien ne change : il relit les cours. */
function today(): Item[] { const day = Math.floor(Date.now() / 36e5); if (memo?.games !== store.games || memo.bot !== store.state.bot || memo.day !== day) memo = { games: store.games, bot: store.state.bot, day, out: program(families(), store.state.bot, ROUND) }; return memo.out; }
export const botUrl = (back: string) => `#/bot?r=${encodeURIComponent(back)}`;
const theory = (t: Target) => Math.ceil(t.ply / 2);

/** La carte qui lance une session : contre quoi, et jusqu'où va la théorie. */
export function botCard(back: string): string {
  const L = today(); if (!L.length) return '';
  return `<section class="surf dcard bot"><h2>Le bot te torpille</h2>${L.map(({ fam, target }) => `<div class="bt-r"><span><b>${esc(fam.name)}</b><small>${plural(fam.games, 'partie')} avec les ${fam.side === 'w' ? 'Blancs' : 'Noirs'}</small></span><em>${theory(target)}<small>coups de théorie</small></em></div>`).join('')}<a class="btn pri block" href="${botUrl(back)}">L'affronter</a></section>`;
}
/** La même chose en une ligne, pour l'accueil. */
export function botRow(back: string, line: (href: string, board: string, title: string, sub: string) => string): string {
  const L = today(); if (!L.length) return ''; const c = new Chess(); for (const m of BR[L[0].target.id].br.moves.slice(0, 14)) tryMove(c, m.san);
  return line(botUrl(back), miniBoard(c, L[0].fam.side), 'Affronte le bot', L.map(x => esc(x.fam.name)).join(', '));
}

/** Un coup qui a compté : `miss` repris après une erreur, `slip` un peu moins bon, `found` difficile et trouvé. */
interface Moment { i: number; kind: 'miss' | 'slip' | 'found'; fen: string; prev: Move | null; san: string; good: { uci: string; san: string; text: string } | null; loss: number; find: number | null; why: string }
interface Done { it: Item; w: number; redo: number; note: string; hard: number; found: number; book: number }

export function mountBot(root: HTMLElement, back: string, head: (t: string, sub: string) => void): () => void {
  const set = today(), out: Done[] = []; let dead = false, k = 0;
  if (!set.length) { root.innerHTML = `<section class="empty"><p>Il faut quelques rapides analysées dans tes ouvertures pour lancer le bot.</p><a class="btn pri block" href="${back}">Retour</a></section>`; return () => { /* rien à nettoyer */ }; }
  root.innerHTML = `<div class="trainer cours">${CURVE_INK}<div class="tboard"><div id="board"></div></div><div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div id="botEnd"></div><div class="actions" id="actions"></div></div></div></div>`;
  coachUnderBoard($('.trainer', root), $('#coach', root));
  const coach = $('#coach', root), acts = $('#actions', root), end = $('#botEnd', root), T = $('.trainer', root), level = myElo();
  const say = (mood: Mood, lead: string, text = '') => { coach.innerHTML = coachSay(mood, `<p class="lead">${lead}</p>${text ? `<p class="why">${text}</p>` : ''}`); };
  const buttons = (html: string, on: Record<string, () => void> = {}) => { acts.className = 'actions'; acts.innerHTML = html; for (const id in on) acts.querySelector('#' + id)?.addEventListener('click', on[id]); };

  let it = set[0], side = it.fam.side, game = new Chess(), last: Move | null = null, ucis: string[] = [], evs: Promise<EngineResult | null>[] = [], finds = new Map<number, Promise<number | null>>(), road = new Map<string, string>();
  let busy = true, redo = 0, tries = 0, turn = 0, limit = SHORTEST, book = 0, note = '', cost = 0, hello = '', moments: Moment[] = [];
  const board = new Board($('#board', root), { movable: () => (busy ? null : side), onMove: m => { void mine(m); } });
  const evalOf = (fen: string, depth = DEPTH, time = TIME, lines = 1) => mainEngine().then(e => e.eval(fen, depth, time, lines)).catch(() => null);
  const paint = (anim = false) => board.set(game, side, last, anim), n = () => game.history().length, mySide = (w: number) => (side === 'w' ? w : 100 - w);
  const chances = (e: EngineResult | null, at: Chess) => { if (at.isGameOver()) return at.isCheckmate() ? (at.turn() === side ? 0 : 100) : 50; return e ? mySide(winPct(e.cp, e.mate)) : null; };
  const raw = (e: EngineResult): RawEval => ({ cp: e.cp, mate: e.mate, best: e.best, pv: e.pv.length ? e.pv : [e.best].filter((u): u is string => !!u) });
  const pvOf = (e: EngineResult) => (e.pv.length ? e.pv : [e.best].filter((u): u is string => !!u));
  const linesOf = (e: EngineResult | null, who = mySide) => (e?.lines ?? []).filter(l => l.pv[0]).map(l => ({ uci: l.pv[0], w: who(winPct(l.cp, l.mate)) }));
  const title = () => head(it.fam.name, `Partie ${k + 1} sur ${set.length}, coup ${Math.floor(n() / 2) + 1}`);
  const taughtHere = (fen: string, uci: string) => taught(side, fen)?.uci === uci || !!BOOK[side][fenKey(fen)]?.user.has(uci);
  void maiaLoad().catch(() => { /* le moteur prendra le relais */ });

  function begin(): void {
    it = set[k]; side = it.fam.side; const len = it.target.ply; road = route(BR[it.target.id].br.moves.slice(0, len).map(m => m.san), side); limit = Math.min(LONGEST, Math.max(SHORTEST, len + BEYOND)); limit += limit % 2;
    game = new Chess(); last = null; ucis = []; redo = tries = book = cost = 0; note = ''; moments = []; finds = new Map(); turn++; end.innerHTML = ''; T.classList.remove('fin'); evs = [evalOf(game.fen())]; buttons(''); paint(); title();
    const L = lastNote(store.state.bot ?? [], it.fam.key); hello = L ? `La dernière fois : ${esc(L)}` : `La ligne la plus dure de ton cours, puis il improvise.`; say('idle', esc(it.fam.name), hello);
    if (side === 'w') busy = false; else void his(900);
  }
  /** Hors de la ligne : parmi ses coups à peine moins bons que le meilleur, celui où je risque le plus de me tromper. Le cours d'abord s'il en connaît. */
  async function torpedo(): Promise<string | null> {
    const fen = game.fen(), his = (w: number) => 100 - mySide(w), e = await evalOf(fen, 12, 480, 4); if (!e) return null;
    const L = linesOf(e, his), top = Math.max(...L.map(l => l.w)), fair = L.filter(l => top - l.w <= 4), known = BOOK[side][fenKey(fen)]?.opp, pool = (known && fair.some(l => known.has(l.uci)) ? fair.filter(l => known.has(l.uci)) : fair).slice(0, 3); if (pool.length < 2) return pool[0]?.uci ?? e.best;
    let best = pool[0].uci, bestV = -1;
    for (const c of pool) { const g = new Chess(fen), m = tryMove(g, uciToObj(c.uci)); if (!m) continue; if (g.isCheckmate()) return c.uci; const [r, h] = await Promise.all([evalOf(g.fen(), 10, 200, 5), maiaMoves(g.fen(), [...ucis, uciOf(m)], level, 2500)]), t = trap(h ?? [], linesOf(r)), v = t.loss - (top - c.w); if (v > bestV) { bestV = v; best = c.uci; } }
    return best;
  }
  async function his(ms = 260): Promise<void> {
    busy = true; const my = turn, i = n(), line = road.get(fenKey(game.fen())); await wait(ms); if (dead || my !== turn) return;
    let m = line ? tryMove(game, line) : null; if (!m) { const u = await torpedo(); if (dead || my !== turn) return; m = u ? tryMove(game, uciToObj(u)) : null; }
    if (!m) { say('oops', 'Le moteur ne répond pas', 'Réessaie dans un instant : il se charge la première fois.'); buttons('<button class="btn" id="bRe">Réessayer</button>', { bRe: () => void his(0) }); return; }
    ucis.push(uciOf(m)); last = m; paint(true); const fen = game.fen(), e = evalOf(fen, DEPTH, TIME, 4); evs.push(e);
    // à quel point c'est difficile : ce que jouerait quelqu'un de mon niveau, et ce que ça lui coûterait
    if (i >= 6) finds.set(n(), Promise.all([e, maiaMoves(fen, ucis.slice(), level, 5000)]).then(([x, h]) => (x && h ? trap(h, linesOf(x)).find : null)).catch(() => null));
    say('idle', num(i, m.san), i < 2 ? hello : ''); if (game.isGameOver() || n() >= limit) return finish();
    busy = false; tries = 0; title();
  }
  async function mine(x: Move): Promise<void> {
    if (busy) return; busy = true; const my = turn, fen = game.fen(), i = n(), prev = last, sent = tryMove(game, { from: x.from, to: x.to, promotion: x.promotion ?? 'q' }); if (!sent) { busy = false; return; }
    const u = uciOf(sent), inBook = taughtHere(fen, u); last = sent; paint(true); const p0 = evs[evs.length - 1]; let p1 = evalOf(game.fen());
    if (!inBook) { let [a, b] = await Promise.all([p0, p1]); if (dead || my !== turn) return; let wb = chances(a, new Chess(fen)), wa = chances(b, game);
      // avant de contester un coup, on relit plus profond, avant et après : un calcul rapide se trompe de quelques points
      if (wb != null && wa != null && wb - wa >= SLIP && wb - wa < 25) { const [a2, b2] = await Promise.all([evalOf(fen, 17, 900), evalOf(game.fen(), 17, 900)]); if (dead || my !== turn) return; if (a2 && b2) { a = a2; b = b2; wb = chances(a, new Chess(fen)); wa = chances(b, game); p1 = Promise.resolve(b2); } }
      if (a && b && wb != null && wa != null && wb - wa >= SLIP) { const m = explain(i, fen, sent, prev, a, b, wb, wa); if (wb - wa >= STOP) return stop(m, wb, wa); if (!tries) moments.push(m); } }
    else if (book === i || book === i - 1) book = i + 1;
    ucis.push(u); evs.push(p1); const again = tries > 0; if (again) board.cheer(sent.to);
    // un coup difficile et trouvé se fête, avec sa raison ; on n'attend pas si le calcul n'est pas fini
    const f = again ? null : await Promise.race([finds.get(i) ?? Promise.resolve(null), wait(700).then(() => null)]); if (dead || my !== turn) return; const hard = f != null && f < HARD;
    if (hard) { board.cheer(sent.to); say('happy', `${num(i, sent.san)} : trouvé`, `${people(f, 'tient ici', 'tiennent ici', 'ne tient ici')}.${inBook ? ` ${esc(taught(side, fen)?.idea ?? '')}` : ''}`); }
    if (game.isGameOver() || n() >= limit) return finish(); void his(hard ? 2200 : again ? 700 : 200);
  }
  function explain(i: number, fen: string, sent: Move, prev: Move | null, a: EngineResult, b: EngineResult, wb: number, wa: number): Moment {
    const f = buildFault({ id: 'bot', sans: [...game.history()], opp: 'Le bot', t: 0, res: 'L' }, i, fen, sent, raw(a), raw(b), wb, wa, prev), L = pvOf(b), c = new Chess(fen); tryMove(c, sent.san); const r = L[0] ? tryMove(c, uciToObj(L[0])) : null;
    return { i, kind: wb - wa >= STOP ? 'miss' : 'slip', fen, prev, san: sent.san, good: a.best ? whyGood(f, fen, a.best, L, BOOK[side]) : null, loss: wb - wa, find: null, why: whyBad(f, fen, sent.san, L) || (r ? `Il répond ${r.san}.` : '') };
  }
  /** Une vraie erreur : ce qu'elle coûte et pourquoi, puis je rejoue. À la troisième, la flèche montre le coup. */
  function stop(m: Moment, wb: number, wa: number): void {
    if (!tries) { redo++; moments.push(m); } tries++; const G = m.good, cls = m.loss >= 20 ? 'blunder' : m.loss >= 10 ? 'mistake' : 'inacc', sign = cls === 'blunder' ? '??' : cls === 'mistake' ? '?' : '?!';
    board.mark({ sq: last!.to, text: sign, cls, label: cls === 'blunder' ? 'Gaffe' : cls === 'mistake' ? 'Erreur' : 'Imprécision' }); SFX.bad();
    if (G && m.loss > cost) { cost = m.loss; const at = `${Math.floor(m.i / 2) + 1}${m.i % 2 ? '' : '.'}`; note = G.text.replace(/^…/, '').startsWith(G.san) ? `${at}${G.text}` : `${at}${m.i % 2 ? '…' : ''}${G.san}${G.text ? `. ${G.text}` : ''}`; }
    say('oops', `${num(m.i, m.san)} : de ${Math.round(wb)} à ${Math.round(wa)} %`, esc(m.why)); const refut = game.fen();
    const again = (show: boolean) => { game = new Chess(); for (const u of ucis) tryMove(game, uciToObj(u)); last = m.prev; paint(); busy = false; buttons('');
      if (show && G) { board.demo(G.uci.slice(0, 2), G.uci.slice(2, 4)); say('talk', num(m.i, G.san), esc(G.text || 'Le plus sûr ici.')); }
      else { say('talk', 'Trouve mieux', `Pas ${esc(m.san)}. ${tries > 1 ? 'Échecs, prises, menaces.' : 'Que veut-il faire ?'}`); buttons('<button class="btn" id="bSol">Voir le coup</button>', { bSol: () => again(true) }); } };
    const see = async () => { const my = turn, c = new Chess(refut), after = await evalOf(refut); buttons(''); for (const u of (after ? pvOf(after) : []).slice(0, 4)) { await wait(650); const x = dead || my !== turn ? null : tryMove(c, uciToObj(u)); if (!x) break; board.set(c, side, x, true); } await wait(500); if (!dead && my === turn) two(false); };
    const two = (line: boolean) => { buttons(`${line ? '<button class="btn" id="bSee">Montre-moi</button>' : ''}<button class="btn pri" id="bBack">Reprendre mon coup</button>`, { bSee: () => void see(), bBack: () => again(tries >= 3) }); if (line) acts.className = 'actions tduo'; };
    two(true);
  }
  /** L'analyse de la partie : la courbe, puis ce qui a compté. Toucher un coup l'amène sur l'échiquier, avec le bon et sa raison. */
  async function finish(): Promise<void> {
    busy = true; const my = turn; title(); buttons(''); say('talk', 'Fin de la partie', "L'app relit la partie."); const E = await Promise.all(evs), F = await Promise.all([...finds].map(async ([i, p]) => [i, await Promise.race([p, wait(1500).then(() => null)])] as const)); if (dead || my !== turn) return;
    const c = new Chess(), W: number[] = [], S = game.history(); let v = 50; for (let i = 0; i <= S.length; i++) { v = chances(E[i] ?? null, c) ?? v; W.push(v); if (i < S.length) { const fen = c.fen(), prev = c.history({ verbose: true }).pop() ?? null, f = F.find(x => x[0] === i)?.[1]; const m = tryMove(c, S[i])!;
      if (f != null && f < HARD) { const had = moments.find(x => x.i === i); if (had) had.find = f; else moments.push({ i, kind: 'found', fen, prev, san: S[i], good: { uci: uciOf(m), san: S[i], text: taught(side, fen)?.idea ?? '' }, loss: 0, find: f, why: '' }); } } }
    const w = Math.round(W[W.length - 1]), hard = moments.filter(m => m.find != null).length, found = moments.filter(m => m.kind === 'found').length, theo = Math.ceil(book / 2);
    out.push({ it, w, redo, note, hard, found, book: theo }); store.state.bot = [{ t: Date.now(), key: it.fam.key, line: it.target.id, w, redo, ...(note ? { note } : {}) }, ...(store.state.bot ?? [])].slice(0, KEEP); save(); markActive(); k++;
    const ok = w >= 45; if (ok) SFX.done(); head(it.fam.name, lineTitle(BR[it.target.id].br.titre));
    const sum = `${theo >= 4 ? `Théorie suivie ${plural(theo, 'coup')}. ` : ''}${hard ? `${plural(found, 'coup difficile trouvé', 'coups difficiles trouvés')} sur ${hard}.` : redo ? `${plural(redo, 'coup repris', 'coups repris')}.` : 'Rien à reprendre.'}`, close = () => { game = new Chess(); for (const u of ucis) tryMove(game, uciToObj(u)); last = game.history({ verbose: true }).pop() ?? null; paint(); say(ok ? 'happy' : 'talk', `${w} % pour toi`, sum); };
    const show = [...moments].sort((a, b) => (b.loss || 6 * (1 - b.find!)) - (a.loss || 6 * (1 - a.find!))).slice(0, 4).sort((a, b) => a.i - b.i), label = (m: Moment) => m.kind === 'found' ? `Trouvé. ${people(m.find!, 'y arrive', 'y arrivent', "n'y arrive")}` : m.good && m.good.san !== m.san ? `Il fallait ${esc(m.good.san)}` : 'Un peu moins bon';
    end.innerHTML = `<div class="bt-c">${curveOf(W, W.length - 1)}</div>${show.length ? `<div class="surf card list bt-m">${show.map((m, j) => `<button class="rowi" type="button" data-m="${j}"><span class="lnv ${m.kind === 'found' ? 'ok' : 'ko'}">${icon(m.kind === 'found' ? 'check' : 'close')}</span><span class="body"><b>${num(m.i, m.san)}</b><small>${label(m)}</small></span>${m.loss ? `<em>−${Math.round(m.loss)} %</em>` : ''}</button>`).join('')}</div>` : ''}`;
    let on = -1; end.querySelectorAll<HTMLButtonElement>('[data-m]').forEach(b => b.addEventListener('click', () => { const j = +b.dataset.m!, m = show[j]; end.querySelectorAll('[data-m]').forEach(x => x.setAttribute('aria-pressed', String(x === b && on !== j)));
      if (on === j) { on = -1; close(); return; } on = j; const g = new Chess(m.fen); board.set(g, side, m.prev); if (m.good) board.demo(m.good.uci.slice(0, 2), m.good.uci.slice(2, 4)); say(m.kind === 'found' ? 'happy' : 'talk', num(m.i, m.good?.san ?? m.san), `${m.good?.text ? esc(m.good.text) : ''}${m.kind === 'found' || !m.why ? '' : ` ${/^Tu /.test(m.why) ? `Avec ${num(m.i, m.san)}, t${esc(m.why.slice(1))}` : /^Il /.test(m.why) ? `Sur ${num(m.i, m.san)}, i${esc(m.why.slice(1))}` : `${num(m.i, m.san)} : ${esc(m.why)}`}`}`.trim() || label(m)); }));
    T.classList.add('fin'); close(); buttons(`<button class="btn pri block" id="bNext">${k < set.length ? `Suivante : ${esc(set[k].fam.name)}` : 'Voir le résultat'}</button>`, { bNext: () => (k < set.length ? begin() : recap()) });
  }
  function recap(): void {
    const ok = out.filter(d => d.w >= 45).length; head('Le résultat', ''); board.destroy();
    root.innerHTML = `<div class="endwrap"><section class="endcard botend"><h1>${ok === out.length ? 'Tu as tout tenu' : ok ? `Tu as tenu ${ok} fois sur ${out.length}` : 'Il t\'a torpillé'}</h1>
      <div class="bt-l">${out.map(d => `<div class="bt-e"><b>${esc(d.it.fam.name)}</b><em class="${d.w >= 45 ? 'ok' : 'bad'}">${d.w} %</em><span class="bt-b"><i class="${d.w >= 45 ? 'ok' : 'bad'}" style="width:${d.w}%"></i>${d.it.fam.exit != null ? `<u style="left:${d.it.fam.exit}%"></u>` : ''}</span><small>${d.hard ? `${d.found} coup${d.found > 1 ? 's' : ''} difficile${d.found > 1 ? 's' : ''} sur ${d.hard}` : d.redo ? plural(d.redo, 'coup repris', 'coups repris') : 'Rien repris'}</small><small>${d.it.fam.exit != null ? `d'habitude ${d.it.fam.exit} %` : ''}</small>${d.note ? `<p>${esc(d.note)}</p>` : ''}</div>`).join('')}</div>
      <div class="row"><button class="btn pri" id="bMore">Trois autres</button><a class="btn" href="${back}">Terminer</a></div></section></div>`;
    SFX.recap(out.map(d => d.w >= 45)); $('#bMore', root).addEventListener('click', () => { stopAll(); stopAll = mountBot(root, back, head); });
  }
  let stopAll = () => { dead = true; try { board.destroy(); } catch { /* déjà fait */ } };
  $('#board', root).classList.add('mine'); begin();
  return () => stopAll();
}
