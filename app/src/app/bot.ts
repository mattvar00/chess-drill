/**
 * Mon Némésis : une partie contre celui qui sait où je me trompe (core/nemesis.ts), depuis le coup 1, puis une autre si je veux. Ciblée, au hasard
 * ou choisie : app/choisir.ts le décide. Ensuite, à chaque coup, le bon coup qu'on me joue vraiment et où moi je perds le plus. Il devine mes coups
 * avant que je les joue. Une vraie erreur arrête la partie : ce qu'elle coûte, pourquoi, et je reprends. À la fin de chaque partie, la leçon
 * qu'elle donne (app/relecture.ts).
 */
import { buildFault, type RawEval } from '../core/analysis';
import { Chess, fenKey, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { whyBad, whyGood } from '../core/explique';
import { cause, envie, ideeOf, look, mayReflex, REAL, type Croise, type IdeeId, type Vise } from '../core/idees';
import { plausible, plyLabel, type Trap } from '../core/nemesis';
import { deepen } from '../core/change';
import { prove, type Ask } from '../core/verifie';
import { pique, type Occasion } from '../core/piques';
import { punish, advice, does, own, learn, parried, passed, type Moment, type Step } from '../core/relecture';
import { lastNote, route, trap, type BotRec } from '../core/torpille';
import { dite, dites, ideeDe } from '../core/idee';
import { forbidden, judge, type Idea } from '../core/etsi';
import { plan, slide } from '../core/usure';
import { briefing, nudge, planAt } from '../core/conseil';
import { filOf, taught } from '../core/trunk';
import { mainLines } from './trunk';
import { move, rich, sceau } from '../ui/notation';
import { winPct } from '../core/winpct';
import { mainEngine, type EngineResult } from '../engine/stockfish';
import { maiaLoad, maiaMoves, moiLoad, moiMoves } from '../engine/maia';
import { Board, LENT } from '../ui/board';
import { calm } from '../ui/motion';
import { coachUnderBoard, nemesis, nemesisSay, type Foe } from '../ui/coach';
import { $, esc } from '../ui/dom';
import { dit, MOT, phrases, reprises } from '../ui/faute';
import { SFX } from '../ui/sound';
import { syncSoon } from './api';
import { myElo } from './loop';
import { explained, mountRelecture, written } from './relecture';
import { aimOf, began, families, idOf, itemOf, pathOf, trapsOf, withSide, type Item, type Mode } from './choisir';
import { knows } from './nemesis';
import { BOOK, markActive, save, store } from './store';

const KEEP = 120, DEPTH = 13, TIME = 420;
/** Une perte (points de chances) qui arrête la partie ; une plus petite, notée pour l'analyse ; la part de joueurs sous laquelle un coup est dit difficile. */
const STOP = 8, SLIP = 4, /** Le Némésis ne joue jamais un coup qui lui coûte plus que ça. */ FORCE = 2, /** Combien de ses bons coups il compare, au plus. */ WIDE = 7, HARD = .45, /** Une menace : ce que je perdrais à passer mon tour. */ THREAT = 14;
/** Après la fin de la ligne, il insiste encore quelques coups. Bornes de la partie, en demi-coups. */
const BEYOND = 8, /** Après ma sortie du cours : dix coups chacun. */ AFTER = 20, /** Au hasard : le nom se lit après quatre coups chacun. */ VEIL = 8, SHORTEST = 24, LONGEST = 46;
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const num = (i: number, san: string) => esc(`${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}${san}`);
/** « 3 joueurs de ton niveau sur 10 tiennent ici ». */
const people = (p: number, one: string, many: string, none: string) => { const k = Math.round(p * 10); return p < .07 ? `Presque personne ${none} à ton niveau` : `${Math.max(1, k)} joueur${k > 1 ? 's' : ''} de ton niveau sur 10 ${k > 1 ? many : one}`; };

export function mountBot(root: HTMLElement, back: string, head: (t: string, sub: string) => void, mode: Mode, key?: string | null): () => void {
  const one = itemOf(mode, key), delta = knows().model; let dead = false, k = 0;
  if (!one) { root.innerHTML = `<section class="empty"><p>Il faut quelques rapides analysées dans tes ouvertures pour que ton Némésis te connaisse.</p><a class="btn pri block" href="${back}">Retour</a></section>`; return () => { /* rien à nettoyer */ }; }
  root.innerHTML = `<div class="trainer cours"><div class="tboard"><div id="board"></div><div class="mstrip bt-s" id="bS" role="list" aria-label="Les coups"></div></div><div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div class="actions" id="actions"></div></div></div></div>`;
  coachUnderBoard($('.trainer', root), $('#coach', root));
  const coach = $('#coach', root), acts = $('#actions', root), T = $('.trainer', root), level = myElo();
  const FACE = { idle: 'smirk', talk: 'smirk', happy: 'grr', oops: 'grin' } as const satisfies Record<string, Foe>;
  const say = (mood: keyof typeof FACE, lead: string, text = '') => { coach.innerHTML = nemesisSay(FACE[mood], `<p class="lead">${lead}</p>${text ? `<p class="why">${text}</p>` : ''}`); };
  const buttons = (html: string, on: Record<string, () => void> = {}) => { acts.className = 'actions'; acts.innerHTML = html; for (const id in on) acts.querySelector('#' + id)?.addEventListener('click', on[id]); };

  type Human = { uci: string; p: number }[];
  let it: Item = one, side = it.fam.side, game = new Chess(), last: Move | null = null, ucis: string[] = [], evs: Promise<EngineResult | null>[] = [], finds = new Map<number, Promise<{ find: number; h: Human } | null>>(), road = new Map<string, string>();
  /** Pendant la démonstration, l'échiquier est à moi : le coup que je joue est une question. */
  let idea: { fen: string; play(m: Move): void } | null = null;
  /** Ce que l'échiquier montre, au fil d'une explication : une flèche qui arrive trop tard ne se dessine pas. */
  let vue = 0;
  let asked: object | null = null, busy = true, redo = 0, tries = 0, turn = 0, limit = SHORTEST, book = 0, note = '', cost = 0, hello = '', moments: Moment[] = [];
  /** Ce qu'il devine de mes coups, demandé avant que je joue ; mon premier coup à chaque endroit ; où est son piège, et si j'y suis tombé. */
  let guess = new Map<number, Promise<Human | null>>(), aim = new Map<number, { san: string; p: number }>(), first = new Map<number, string>(), nest = new Map<string, Trap>(), trapAt = new Map<number, Trap>(), met = new Map<string, boolean>(), why = new Map<number, Promise<Pick<Moment, 'menace' | 'lure'>>>();
  /** Mes idées : celle qui m'attend à chaque coup (core/idees.ts), celles que j'ai croisées, et mes erreurs au premier essai. */
  let vises = new Map<number, Promise<Vise | null>>(), croise: Croise[] = [], misses: [number, string][] = [];
  const soon = <X>(p: Promise<X>, ms: number) => Promise.race([p, wait(ms).then(() => null)]);
  const base = (store.state.bot ?? []).length, times = new Map<Occasion, number>(), said = (o: Occasion, f = {}) => { const k = times.get(o) ?? 0; times.set(o, k + 1); return esc(pique(o, f, base + k)); }, factsOf = (t: Trap) => ({ coup: plyLabel(t.sans.length, t.bad), fois: t.did, sur: t.seen });
  const mePlays = (fen: string, prior: string[], ms: number) => moiMoves(delta, fen, prior, level, ms).then(h => h ?? maiaMoves(fen, prior, level, ms));
  const board = new Board($('#board', root), { movable: () => (idea || !busy ? side : null), onMove: m => { if (idea) idea.play(m); else void mine(m); },
    onBlocked: (from, to) => { const t = forbidden(idea?.fen ?? game.fen(), from, to); if (t) { vue++; void board.idee(null); say('talk', 'Coup interdit', esc(t)); } return !!t; } });
  const evalOf = (fen: string, depth = DEPTH, time = TIME, lines = 1) => mainEngine().then(e => e.eval(fen, depth, time, lines)).catch(() => null);
  /** Les coups de la partie, sous l'échiquier : on sait toujours où on en est. */
  const strip = () => { const L = game.history(), el = $('#bS', root); el.innerHTML = L.length ? L.map((s, i) => `<span class="mc${i === L.length - 1 ? ' cur' : ''}" role="listitem">${i % 2 ? '' : `<span class="n">${i / 2 + 1}.</span>`}${move(s)}</span>`).join('') : '<span class="mc">Départ</span>'; el.scrollLeft = el.scrollWidth; };
  const paint = (anim = false) => { board.set(game, side, last, anim); strip(); }, n = () => game.history().length, mySide = (w: number) => (side === 'w' ? w : 100 - w);
  const chances = (e: EngineResult | null, at: Chess) => { if (at.isGameOver()) return at.isCheckmate() ? (at.turn() === side ? 0 : 100) : 50; return e ? mySide(winPct(e.cp, e.mate)) : null; };
  const raw = (e: EngineResult): RawEval => ({ cp: e.cp, mate: e.mate, best: e.best, pv: e.pv.length ? e.pv : [e.best].filter((u): u is string => !!u) });
  const pvOf = (e: EngineResult) => (e.pv.length ? e.pv : [e.best].filter((u): u is string => !!u));
  const linesOf = (e: EngineResult | null, who = mySide) => (e?.lines ?? []).filter(l => l.pv[0]).map(l => ({ uci: l.pv[0], w: who(winPct(l.cp, l.mate)) }));
  /** Ses réponses à un coup, la pire pour moi d'abord. */
  const repliesTo = (depth: number, time: number) => async (fen: string) => { const r = await evalOf(fen, depth, time, 3); return r ? linesOf(r).sort((a, b) => a.w - b.w) : null; };
  /** Au hasard, le nom reste caché tant que les premiers coups ne l'ont pas dit : reconnaître fait partie du jeu. */
  const hidden = () => it.mode === 'hasard' && game.history().length < VEIL, name = () => (hidden() ? 'Quelle ouverture ?' : it.fam.name);
  const title = () => (hidden() ? head('Au hasard', `A${withSide(it.fam)}`) : head(it.fam.name, `${aimOf(it)}, a${withSide(it.fam)}`));
  const taughtHere = (fen: string, uci: string) => taught(side, fen)?.uci === uci || !!BOOK[side][fenKey(fen)]?.user.has(uci);
  void maiaLoad().catch(() => { /* le moteur prendra le relais */ }); void moiLoad(delta).catch(() => { /* Maia prendra le relais */ });

  function begin(): void {
    side = it.fam.side; const path = pathOf(it), len = path.length;
    // s'il me laisse sortir de son chemin, un autre de ses pièges peut encore se présenter
    const mine = trapsOf(families()).filter(x => x.trap.side === side).map(x => x.trap); road = new Map([...(it.suite ? [] : [...mine].reverse().flatMap(t => [...route(t.sans, side)])), ...route(path, side)]);
    nest = new Map(mine.map(t => { const c = new Chess(); for (const x of t.sans) tryMove(c, x); return [fenKey(c.fen()), t]; })); guess = new Map(); aim = new Map(); first = new Map(); trapAt = new Map(); met = new Map(); why = new Map(); vises = new Map(); croise = []; misses = []; aided = new Set(); teased = false; worn = false; limit = Math.min(LONGEST, Math.max(SHORTEST, len + (it.suite ? AFTER : BEYOND))); limit += limit % 2;
    game = new Chess(); last = null; ucis = []; redo = tries = book = cost = 0; note = ''; moments = []; finds = new Map(); turn++; vue++; leave(); T.hidden = false; evs = [evalOf(game.fen())]; buttons(''); paint(); title();
    const L = hidden() ? '' : lastNote(store.state.bot ?? [], it.fam.key); hello = L ? `La dernière fois : ${esc(L)}` : said('debut'); say('idle', esc(name()), hello);
    // une ouverture que je connais peu : le coach en dit l'idée avant le premier coup. Il ne dit pas où est le piège
    const M = mainLines(it.fam.sys), seen = (store.state.bot ?? []).filter(r => r.key === it.fam.key).length, idea = M.length && M.filter(m => m.ok).length / M.length < .4 && seen < 3 && !hidden() ? briefing(filOf(it.fam.sys), path) : null;
    const start = () => { buttons(''); say('idle', esc(name()), hello); if (side === 'w') { busy = false; offer(); } else void his(900); };
    if (!idea) return start(); coach.innerHTML = nemesisSay(FACE.talk, `<p class="lead">Tu la connais peu</p><p class="why">${rich(idea.idee)}</p>`); buttons('<button class="btn pri" id="bGo">Jouer</button>', { bGo: start });
  }
  /**
   * Hors de la ligne : parmi ses coups à peine moins bons que le meilleur, celui où je risque le plus de me tromper, et d'abord par une de mes idées :
   * elles reviennent ainsi dans des positions toujours nouvelles. Le cours d'abord s'il en connaît.
   */
  async function torpedo(): Promise<string | null> {
    const fen = game.fen(), his = (w: number) => 100 - mySide(w), e = await evalOf(fen, 16, 1100, 10); if (!e) return null;
    const L = linesOf(e, his), top = Math.max(...L.map(l => l.w)), h0 = await maiaMoves(fen, ucis.slice(), level, 1500), good = L.filter(l => top - l.w <= FORCE), fair = plausible(good, h0), known = BOOK[side][fenKey(fen)]?.opp, pool = (known && fair.some(l => known.has(l.uci)) ? fair.filter(l => known.has(l.uci)) : fair).slice(0, 3), likely = new Map<string, Human>();
    const answer = async (u: string): Promise<Human> => { let h = likely.get(u); if (!h) { const g = new Chess(fen), m = tryMove(g, uciToObj(u)); likely.set(u, h = (m && await mePlays(g.fen(), [...ucis, uciOf(m)], 2500)) || []); } return h; };
    // ses autres bons coups, même plus rares, s'ils peuvent m'amener à une de mes idées : lu sur l'échiquier, sans moteur
    if (ucis.length >= 5) for (const l of good) { if (pool.length >= WIDE) break; if (pool.includes(l) || !h0?.some(h => h.uci === l.uci && h.p >= .01)) continue; const g = new Chess(fen); if (tryMove(g, uciToObj(l.uci)) && (await answer(l.uci)).some(h => h.p >= REAL && mayReflex(g.fen(), h.uci))) pool.push(l); }
    if (pool.length < 2) return pool[0]?.uci ?? e.best;
    let best = pool[0].uci, bestV = -1, hope: { san: string; p: number } | null = null, aimed: Vise | null = null; const recs = store.state.bot ?? [];
    for (const c of pool) { const g = new Chess(fen), m = tryMove(g, uciToObj(c.uci)); if (!m) continue; if (g.isCheckmate()) return c.uci; const [r, h] = await Promise.all([evalOf(g.fen(), 10, 200, 5), answer(c.uci)]), t = trap(h, linesOf(r)), z = ucis.length >= 5 ? await look(g.fen(), h, linesOf(r), repliesTo(10, 150)) : null, v = t.loss - (top - c.w) + envie(z, recs); if (v > bestV) { bestV = v; best = c.uci; aimed = z; hope = z ?? hopeOf(g.fen(), h, linesOf(r)); } }
    if (hope) aim.set(ucis.length + 1, hope); vises.set(ucis.length + 1, Promise.resolve(aimed)); return best;
  }
  /** Le coup qu'il espère de moi : le plus probable parmi ceux qui me coûtent. */
  function hopeOf(fen: string, h: Human, L: { uci: string; w: number }[]): { san: string; p: number } | null { if (!L.length) return null; const W = new Map(L.map(l => [l.uci, l.w])), top = Math.max(...L.map(l => l.w)), low = Math.min(...L.map(l => l.w)), x = h.filter(m => m.p >= .15 && top - (W.get(m.uci) ?? low) >= STOP).sort((a, b) => b.p - a.p)[0], m = x && tryMove(new Chess(fen), uciToObj(x.uci)); return m ? { san: m.san, p: x.p } : null; }
  async function his(ms = 260, tease = false): Promise<void> {
    busy = true; const my = turn, i = n(), line = road.get(fenKey(game.fen())); await wait(ms); if (dead || my !== turn) return;
    let m = line ? tryMove(game, line) : null;
    // même un coup du cours se vérifie : il ne joue pas une erreur pour me faire réviser
    if (m) { const f = new Chess(); for (const u of ucis) tryMove(f, uciToObj(u)); const [a, b] = await Promise.all([evs[evs.length - 1] ?? evalOf(f.fen()), evalOf(game.fen())]), x = chances(a, f), y = chances(b, game); if (dead || my !== turn) return; if (x != null && y != null && y - x > FORCE + 2) { game.undo(); m = null; } }
    if (!m) { const u = await torpedo(); if (dead || my !== turn) return; m = u ? tryMove(game, uciToObj(u)) : null; }
    if (!m) { say('oops', 'Le moteur ne répond pas', 'Réessaie dans un instant : il se charge la première fois.'); buttons('<button class="btn" id="bRe">Réessayer</button>', { bRe: () => void his(0) }); return; }
    ucis.push(uciOf(m)); last = m; paint(true); const fen = game.fen(), e = evalOf(fen, DEPTH, TIME, 4); evs.push(e);
    // à quel point c'est difficile : ce que jouerait quelqu'un de mon niveau, et ce que ça lui coûterait
    if (i >= 6) finds.set(n(), Promise.all([e, maiaMoves(fen, ucis.slice(), level, 5000)]).then(([x, h]) => (x && h ? { find: trap(h, linesOf(x)).find, h } : null)).catch(() => null));
    // ce que je vais jouer, d'après lui : demandé maintenant, avant mon coup
    if (i >= 5) guess.set(n(), moiMoves(delta, fen, ucis.slice(), level, 5000)); // dans son cours aussi, une de mes idées peut m'attendre : on la compte pareil
    if (i >= 5 && !vises.has(n())) vises.set(n(), Promise.all([e, guess.get(n())!]).then(([x, h]) => (x && h ? look(fen, h, linesOf(x), repliesTo(10, 150)) : null)).catch(() => null));
    const T = nest.get(fenKey(fen)); if (T) { trapAt.set(n(), T); aim.set(n(), { san: T.bad, p: T.p }); }
    say('idle', num(i, m.san), i < 2 || tease ? hello : 'À toi.'); if (tease) hello = ''; if (game.isGameOver() || n() >= limit) return finish();
    busy = false; tries = 0; title(); offer(); if (!worn && !T && i >= 13) void wear(i, m.san);
  }
  /** Je glisse sans faute nette : il le dit une fois, avec ce qu'il prépare. La partie ne s'arrête pas. */
  let worn = false;
  async function wear(i: number, san: string): Promise<void> {
    const my = turn, fen = game.fen(), sans = game.history(), L = await Promise.all(evs); if (dead || my !== turn || game.fen() !== fen) return;
    const c = new Chess(), W: number[] = []; let v = 50; for (let q = 0; q <= sans.length; q++) { v = chances(L[q] ?? null, c) ?? v; W.push(v); if (q < sans.length) tryMove(c, sans[q]); }
    const s = slide(sans, W, side, q => linesOf(L[q] ?? null), [], 9), f = s && passed(fen), e = f ? await evalOf(f, 15, 700) : null, p = e?.best ? plan(fen, side, e.best) : ''; if (!s || dead || my !== turn || game.fen() !== fen || busy || step) return;
    worn = true; say('happy', num(i, san), `Tu glisses sans faute nette : ${s.a} → ${s.b} %. ${p ? `Je prépare ${esc(p.replace(/\bson\b/g, 'mon').replace(/\bsa\b/g, 'ma'))}. Tu fais quoi ?` : 'Que ferais-je avec un coup de plus ?'}`);
  }
  /** Le conseil : trois marches. Une phrase, puis la pièce, puis le coup et sa raison. */
  let step = 0, danger: string | null = null, aided = new Set<number>(), teased = false;
  const offer = () => { step = 0; danger = null; const F = game.fen(); buttons(`<button class="btn bt-c1" id="bCs">${nemesis(FACE.idle)}<span>Conseil</span></button>`, { bCs: () => void advise(F) }); if (last && taught(side, F)) say('idle', num(n() - 1, last!.san), n() < 3 && hello ? hello : 'Ton cours connaît cette position.'); };
  async function advise(fen: string): Promise<void> {
    if (busy || game.fen() !== fen) return; const my = turn, i = n(), B = $<HTMLButtonElement>('#bCs', root), s = ++step; B.disabled = true; const e = await evs[evs.length - 1]; if (dead || my !== turn || n() !== i) return;
    const t = taught(side, fen), best = t?.uci ?? e?.best, x = best ? tryMove(new Chess(fen), uciToObj(best)) : null; if (!best || !x) { B.disabled = false; return; }
    const next = (label: string) => { B.disabled = false; B.querySelector('span')!.textContent = label; }, tell = (lead: string, text: string) => { coach.innerHTML = nemesisSay(FACE.talk, `<p class="lead">${lead}</p><p class="why">${rich(text)}</p>`); };
    if (s === 1) { const w = chances(e, new Chess(fen)), k = w == null ? null : await stakes(fen, best, w, null); if (dead || my !== turn || n() !== i) return; danger = k?.menace ?? null; tell('Conseil', nudge(fen, best, danger, planAt(filOf(it.fam.sys), game.history()))); next('La pièce'); return; }
    aided.add(i); if (s === 2) { board.hint([best.slice(0, 2)]); next('Le coup'); return; }
    board.demo(best.slice(0, 2), best.slice(2, 4)); tell(num(i, x.san), advice({ i, kind: t?.idea ? 'miss' : 'found', menace: danger, fen, prev: last, san: x.san, uci: best, good: { uci: best, san: x.san, text: t?.idea ?? '' }, wb: 50, wa: 50, loss: 0, find: null, why: '', reply: [], line: [], me: null, level: null }).join(' ') || 'Le plus sûr ici.'); next('Joue-le'); $('#bCs', root).setAttribute('disabled', '');
  }
  async function mine(x: Move): Promise<void> {
    if (busy) return; busy = true; $<HTMLButtonElement>('#bCs', root)?.setAttribute('disabled', ''); const my = turn, fen = game.fen(), i = n(), prev = last, sent = tryMove(game, { from: x.from, to: x.to, promotion: x.promotion ?? 'q' }); if (!sent) { busy = false; return; }
    const u = uciOf(sent), inBook = taughtHere(fen, u); if (i < 2) began(it); last = sent; paint(true); const fresh = !first.has(i), here = fresh ? trapAt.get(i) : undefined, G = here ? null : await Promise.race([guess.get(i) ?? Promise.resolve(null), wait(60).then(() => null)]), seen = here ? here.badU === u : G?.[0]?.uci === u; if (fresh) first.set(i, u); if (dead || my !== turn) return; const p0 = evs[evs.length - 1]; let p1 = evalOf(game.fen());
    if (!inBook) { let [a, b] = await Promise.all([p0, p1]); if (dead || my !== turn) return; let wb = chances(a, new Chess(fen)), wa = chances(b, game);
      // avant de contester un coup, on relit plus profond, avant et après : un calcul rapide se trompe de quelques points
      if (wb != null && wa != null && wb - wa >= SLIP && wb - wa < 25) { const [a2, b2] = await Promise.all([evalOf(fen, 17, 900), evalOf(game.fen(), 17, 900)]); if (dead || my !== turn) return; if (a2 && b2) { a = a2; b = b2; wb = chances(a, new Chess(fen)); wa = chances(b, game); p1 = Promise.resolve(b2); } }
      // son piège a été mesuré à tête reposée : un téléphone lent ne doit pas me laisser passer à travers
      const sure = trapAt.get(i), known = !!sure && sure.badU === u && a && b && (wb ?? 0) - (wa ?? 0) < STOP; if (known) { wb = sure!.top; wa = sure!.top - sure!.loss; }
      if (a && b && wb != null && wa != null && wb - wa >= SLIP) { const m = explain(i, fen, sent, prev, a, b, wb, wa); if (known) m.reply = sure!.pv.slice(1); if (wb - wa >= STOP) { m.reply = await further(m, sure?.badU === u ? sure.pv.slice(1) : undefined); if (!tries) say('talk', num(i, m.san), 'Je vérifie.'); m.proof = await certain(m); const id = tries ? null : await blame(i, m); if (dead || my !== turn) return; if (!tries) misses.push([i, m.san]); return stop(m, wb, wa, seen, here, id); } if (!tries) moments.push(m); } }
    else if (book === i || book === i - 1) book = i + 1;
    ucis.push(u); evs.push(p1); const again = tries > 0; if (again) board.cheer(sent.to);
    // une de mes idées m'attendait ici, et je ne suis pas tombé dedans
    const V = fresh && !aided.has(i) ? await soon(vises.get(i) ?? Promise.resolve(null), 300) : null; if (dead || my !== turn) return; if (V) croise.push({ id: V.id, i, san: V.san, p: +V.p.toFixed(2), fell: false });
    if (aided.has(i)) { board.cheer(sent.to); if (!teased) { teased = true; hello = said('aide'); } if (game.isGameOver() || n() >= limit) return finish(); void his(500, true); return; }
    if (here) { met.set(here.id, false); board.cheer(sent.to); say('happy', `${sceau('ok')}${num(i, sent.san)} évite le piège`, said('evite', factsOf(here))); if (game.isGameOver() || n() >= limit) return finish(); void his(2600); return; }
    // un coup difficile et trouvé se fête, avec sa raison ; on n'attend pas si le calcul n'est pas fini
    const f = again ? null : (await Promise.race([finds.get(i) ?? Promise.resolve(null), wait(700).then(() => null)]))?.find ?? null; if (dead || my !== turn) return; const hard = f != null && f < HARD; let read = 0;
    if (hard) { board.cheer(sent.to); say('happy', `${sceau('ok')}${num(i, sent.san)} est bien vu`, `${people(f, 'tient ici', 'tiennent ici', 'ne tient ici')}.${inBook ? ` ${esc(taught(side, fen)?.idea ?? '')}` : ''}`);
      // pourquoi il était nécessaire : cherché maintenant, dit dès que c'est trouvé, gardé pour la relecture
      const wb = chances(await p0, new Chess(fen)), h = (await finds.get(i))?.h ?? null; if (wb != null) why.set(i, stakes(fen, u, wb, h)); const t = (await soon(why.get(i) ?? Promise.resolve(null), 2000)); if (dead || my !== turn) return;
      const T = t?.menace ? parried({ fen, menace: t.menace, good: { uci: u, san: sent.san, text: '' } } as Moment).join(' ') : ''; if (T && !(inBook && taught(side, fen)?.idea)) { say('happy', `${sceau('ok')}${num(i, sent.san)} est bien vu`, esc(T)); read = 3600; } }
    if (game.isGameOver() || n() >= limit) return finish(); void his(hard ? read || 1200 : again ? 700 : 200);
  }
  /** L'idée derrière mon erreur, s'il y en a une : sa réponse en est bien la cause, ou le plan qui m'attendait est resté là. Notée une fois. */
  async function blame(i: number, m: Moment): Promise<IdeeId | null> {
    const V = await soon(vises.get(i) ?? Promise.resolve(null), 300), at = new Chess(m.fen); tryMove(at, m.san); const L = await repliesTo(14, 400)(at.fen()), c = L && cause(m.fen, m.uci, m.wb, L), id = c?.id ?? (V && ideeOf(V.id)?.plan ? V.id : null);
    if (id) croise.push({ id, i, san: m.san, p: V?.id === id ? +V.p.toFixed(2) : 0, fell: true }); return id;
  }
  /** Une vraie erreur mérite un calcul plus long : c'est sa punition que je vais lire. Et si la suite est coupée trop court pour dire pourquoi, on la prolonge. */
  async function further(m: Moment, trapped?: string[]): Promise<string[]> {
    // son piège : sa punition a été calculée longuement, je lis celle-là si elle conclut
    if (trapped && punish(m.fen, m.san, trapped).key >= 0) return trapped;
    const at = new Chess(m.fen); tryMove(at, m.san); const deep = await evalOf(at.fen(), 20, 1400); const w = chances(deep, at); if (deep && w != null && m.wb - w >= STOP) { m.wa = w; m.loss = m.wb - w; } let L = deep ? pvOf(deep) : m.reply; for (let k = 0; k < 2 && punish(m.fen, m.san, L).key < 0 && L.length < 9; k++) { const c = new Chess(m.fen); tryMove(c, m.san); if (!L.every(u => tryMove(c, uciToObj(u))) || c.isGameOver()) break; const e = await evalOf(c.fen(), 16, 700); if (!e) break; L = [...L, ...pvOf(e)]; } return L;
  }
  /** Chaque phrase de l'explication est essayée au moteur avant de s'afficher (core/verifie.ts). Trop lent, ou déjà écrite à la main : rien. */
  const certain = async (m: Moment) => { if (written(side, m)) return null; const ask: Ask = async fen => { const e = await evalOf(fen, 16, 350), w = chances(e, new Chess(fen)); return e && w != null ? { w, pv: pvOf(e) } : null; }, P = await soon(prove(m, ask).catch(() => null), 6000); return P && deepen(m, P, ucis.slice(0, m.i), ask).catch(() => P); };
  /** Pourquoi un coup était nécessaire : ce qu'il menaçait (on lui laisse un coup de plus), et le coup tentant qui perdait, avec sa punition. */
  async function stakes(fen: string, u: string, w: number, h: Human | null): Promise<Pick<Moment, 'menace' | 'lure'>> {
    const f = passed(fen), out: Pick<Moment, 'menace' | 'lure'> = { menace: null, lure: null };
    if (f) { const e = await evalOf(f, 13, 450), v = chances(e, new Chess(f)); if (e?.best && v != null && w - v >= THREAT) out.menace = e.best; }
    for (const x of [...(h ?? [])].sort((a, b) => b.p - a.p).filter(x => x.uci !== u && x.p >= .12).slice(0, 2)) { const g = new Chess(fen), m = tryMove(g, uciToObj(x.uci)); if (!m) continue; const e = await evalOf(g.fen(), 13, 450), wa = chances(e, g); if (e && wa != null && w - wa >= STOP) { out.lure = { uci: x.uci, san: m.san, p: x.p, wa, reply: pvOf(e) }; break; } }
    return out;
  }
  function explain(i: number, fen: string, sent: Move, prev: Move | null, a: EngineResult, b: EngineResult, wb: number, wa: number): Moment {
    const f = buildFault({ id: 'bot', sans: [...game.history()], opp: 'Le bot', t: 0, res: 'L' }, i, fen, sent, raw(a), raw(b), wb, wa, prev), L = pvOf(b), c = new Chess(fen); tryMove(c, sent.san); const r = L[0] ? tryMove(c, uciToObj(L[0])) : null;
    return { i, kind: wb - wa >= STOP ? 'miss' : 'slip', fen, prev, san: sent.san, uci: uciOf(sent), wb, wa, reply: L, line: pvOf(a), me: null, level: null, good: a.best ? whyGood(f, fen, a.best, L, BOOK[side]) : null, loss: wb - wa, find: null, why: whyBad(f, fen, sent.san, L) || (r ? `Il répond ${r.san}.` : '') };
  }
  /** Une vraie erreur : ce qu'elle coûte et pourquoi, puis je rejoue. À la troisième, la flèche montre le coup. */
  function stop(m: Moment, wb: number, wa: number, seen: boolean, here?: Trap, id: IdeeId | null = null): void {
    if (here) met.set(here.id, true); const jab = tries ? '' : here && seen ? said('piege', factsOf(here)) : seen ? said('prevu') : said('surpris');
    if (!tries) { redo++; moments.push(m); } tries++; const G = m.good, cls = m.loss >= 20 ? 'blunder' : m.loss >= 10 ? 'mistake' : 'inacc', sign = cls === 'blunder' ? '??' : cls === 'mistake' ? '?' : '?!';
    board.mark({ sq: last!.to, text: sign, cls, label: cls === 'blunder' ? 'Gaffe' : cls === 'mistake' ? 'Erreur' : 'Imprécision' }); SFX.bad();
    if (G && m.loss > cost) { cost = m.loss; const at = `${Math.floor(m.i / 2) + 1}${m.i % 2 ? '' : '.'}`; note = G.text.replace(/^…/, '').startsWith(G.san) ? `${at}${G.text}` : `${at}${m.i % 2 ? '…' : ''}${G.san}${G.text ? `. ${G.text}` : ''}`; }
    // la question à me poser la prochaine fois, quand l'erreur en donne une. Sinon la pique, s'il reste de la place
    const X = explained(side, m), E = X.ko, T = phrases(E), ko = E.join(' '), R = id ? ideeOf(id)!.regle : X.rule;
    say('oops', `${sceau(cls, sign)}${esc(m.san)} ${MOT[sign]}<em>−${Math.round(wb - wa)} %</em>`, `<span class="ft-p">${T}</span>${R ? `<i class="jab">${esc(R)}</i>` : jab && ko.length < 100 ? `<i class="jab">${jab}</i>` : ''}`); const refut = game.fen();
    // sa réponse, dessinée si la bulle en parle : la flèche part quand l'œil a lu le signe
    const at1 = new Chess(refut), r1 = m.reply[0] ? tryMove(at1, uciToObj(m.reply[0])) : null, dit1 = r1 && dites(E, r1.san), I1 = r1 && dit1 != null ? ideeDe(refut, r1, r1.san.includes('+') ? `${dit1} avec échec` : dit1, true) : null, ici = ++vue; if (I1) setTimeout(() => { if (!dead && vue === ici) void board.idee(I1); }, 350);
    const again = (show: boolean) => { idea = null; asked = null; vue++; game = new Chess(); for (const u of ucis) tryMove(game, uciToObj(u)); last = m.prev; paint(); busy = false; buttons('');
      if (show && G) { board.demo(G.uci.slice(0, 2), G.uci.slice(2, 4)); say('talk', num(m.i, G.san), esc(explained(side, m).ok[0] || 'Le plus sûr ici.')); }
      else { say('talk', 'Trouve mieux', `Pas ${esc(m.san)}. ${tries > 1 ? 'Échecs, prises, menaces.' : 'Que veut-il faire ?'}`); buttons('<button class="btn" id="bSol">Voir le coup</button>', { bSol: () => again(true) }); } };
    const P = punish(m.fen, m.san, m.reply), plies = (g: Chess) => { const f = g.fen().split(' '); return (+f[5] - 1) * 2 + (f[1] === 'b' ? 1 : 0); };
    const two = (line: boolean) => { buttons(`${line ? '<button class="btn" id="bSee">Montre-moi</button>' : ''}<button class="btn pri" id="bBack">Reprendre mon coup</button>`, { bSee: () => (roads.length ? road1(0) : demo(P.steps, P.key, P.end, refut, null)), bBack: () => again(tries >= 3) }); if (line) acts.className = 'actions tduo'; };
    /**
     * La suite de l'explication, un coup à la fois et à mon rythme, jusqu'à celui qui dit pourquoi. À chaque fois que c'est à moi, je peux jouer mon idée :
     * il y répond, et cette réponse est une autre démonstration, d'où `back` me ramène. `intro` : ce que vaut mon idée, dit sur sa réponse.
     */
    function demo(S: Step[], key: number, end: string, from: string, back: (() => void) | null, intro?: Idea, then?: () => void): void {
      const show = (k: number): void => { const c = new Chess(from); let y: Move | null = null, f = from; asked = null; for (let q = 0; q <= k; q++) { f = c.fen(); y = tryMove(c, S[q].san); } if (!y) return two(true); const x = S[k], over = k === S.length - 1, ici = ++vue;
        // la pièce suit sa flèche, qui s'efface ; posée, elle montre ce qu'elle attaque ou menace
        board.set(c, side, y, true, false, LENT); const d = intro && !k ? dite([intro.text], x.san) : x.text, I = x.me || d == null ? null : ideeDe(f, y, d, false); if (I) setTimeout(() => { if (!dead && vue === ici) void board.idee(I); }, LENT + 60);
        const t = intro && !k ? intro.text : `${x.text}${over && end ? ` ${end}` : ''}`, open = c.turn() === side && !c.isGameOver();
        say(k === key ? 'oops' : 'talk', intro && !k ? `<span>${esc(intro.lead)}</span>` : esc(dit(x.san, x.m.color === side).replace(/^./, z => z.toUpperCase())), `${esc(t)}${open && t.length < 120 && (!k || k === key || over) && !intro ? '<i class="jab">Une autre idée ? Joue-la.</i>' : ''}`);
        idea = { fen: c.fen(), play: z => { if (!over && S[k + 1].san === z.san) return show(k + 1); void test(c.fen(), z, () => show(k)); } }; if (!open) idea = null;
        const more = !over && !(intro && intro.verdict !== 'pire'), other = over && !back && then;
        buttons(`<button class="btn${more ? '' : back ? ' pri' : ''}" id="bBack">${back ? 'Revenir' : over ? 'Revoir' : 'Reprendre'}</button>${more ? '<button class="btn pri" id="bNext">Coup suivant</button>' : back ? '' : other ? '<button class="btn pri" id="bThen">L\'autre reprise</button>' : '<button class="btn pri" id="bAgain">Reprendre mon coup</button>'}`, { bThen: () => then?.(), bNext: () => void suit(k + 1, c.fen()), bAgain: () => again(tries >= 3), bBack: () => { if (back) back(); else if (over) show(0); else again(tries >= 3); } }); acts.className = 'actions tduo'; };
      /** Sa prise s'annonce d'abord : la flèche part, puis la pièce. */
      const suit = async (k: number, f: string) => { const x = S[k], I = x.me || !x.m.captured ? null : ideeDe(f, x.m, '', true); if (!I) return show(k); const ici = ++vue; idea = null; acts.querySelectorAll('button').forEach(b => { b.disabled = true; }); await soon(board.idee(I), 900); await wait(calm() ? 700 : 160); if (!dead && vue === ici) show(k); };
      show(0);
    }
    async function test(fen: string, z: Move, back: () => void): Promise<void> {
      idea = null; const c = new Chess(fen), y = tryMove(c, z.san); if (!y) return back(); const mark = {}; asked = mark; vue++; board.set(c, side, y, true); say('talk', num(plies(c) - 1, y.san), 'Je regarde.'); buttons('<button class="btn" id="bBack">Revenir</button>', { bBack: back });
      const [a, b] = await Promise.all([evalOf(fen, 18, 1000), c.isGameOver() ? null : evalOf(c.fen(), 18, 1200)]); if (dead || asked !== mark) return; const w0 = chances(a, new Chess(fen)), w1 = chances(b, c); if (w0 == null || w1 == null) { say('talk', 'Je ne sais pas', 'Le moteur n\'a pas répondu à temps. Rejoue-le.'); return; }
      const J = judge(fen, y, b ? pvOf(b) : [], w0, w1, m.fen); if (!J.steps.length) { say(J.verdict === 'mat' ? 'happy' : 'talk', `<span>${esc(J.lead)}</span>`, esc(J.text)); return; }
      demo(J.steps, J.key, '', c.fen(), back, J);
    }
    // « Montre-moi » joue les suites que la bulle raconte, pas une autre
    const roads = reprises(explained(side, m).ko, m.proof?.tried?.map(x => x.san)).map(r => { const c = new Chess(refut), S: Step[] = []; for (const san of r.sans) { const y = tryMove(c, san.replace('…', '')); if (!y) return []; const q = S.length; S.push({ san: y.san, m: y, me: y.color === side, hit: [], text: q > 1 ? `${r.text}.` : '' }); } return S; }).filter(S => S.length > 2);
    function road1(k: number): void { demo(roads[k], 2, '', refut, null, undefined, k + 1 < roads.length ? () => road1(k + 1) : undefined); }
    two((roads.length > 0 || P.key >= 0) && !explained(side, m).ko.some(x => x.startsWith('Tu avais mieux')));
  }
  let leave = () => { /* aucune relecture ouverte */ };
  /** La partie est finie : on la relit comme une leçon. */
  /** L'idée à retenir de la partie : celle où je suis tombé, sinon une que j'ai évitée. */
  const met1 = (): [string, boolean] | undefined => { const x = croise.find(x => x.fell) ?? croise[0], i = x && ideeOf(x.id); return i ? [i.nom, x.fell] : undefined; };
  async function finish(): Promise<void> {
    busy = true; const my = turn; title(); buttons(''); say('talk', 'Fin de la partie', "Je relis la partie."); const E = await Promise.all(evs), F = new Map(await Promise.all([...finds].map(async ([i, p]) => [i, await soon(p, 1500)] as const))), H = new Map(await Promise.all([...guess].map(async ([i, p]) => [i, await soon(p, 800)] as const))); if (dead || my !== turn) return;
    const c = new Chess(), W: number[] = [], S = game.history(), ideas = new Map<number, string>(), share = (h: Human | null | undefined, u: string) => (h?.length ? h.find(x => x.uci === u)?.p ?? 0 : null); let v = 50;
    for (let i = 0; i <= S.length; i++) { v = chances(E[i] ?? null, c) ?? v; W.push(v); if (i === S.length) break; const fen = c.fen(), prev = c.history({ verbose: true }).pop() ?? null, f = F.get(i)?.find, t = c.turn() === side ? taught(side, fen) : null, m = tryMove(c, S[i])!; if (t && t.uci === uciOf(m)) ideas.set(i + 1, t.idea);
      const had = moments.find(x => x.i === i); if (had) { had.find = f ?? null; had.me = share(H.get(i), had.uci); had.level = share(F.get(i)?.h, had.uci); }
      else if (f != null && f < HARD && !aided.has(i)) moments.push({ i, kind: 'found', fen, prev, san: S[i], uci: uciOf(m), good: { uci: uciOf(m), san: S[i], text: t?.idea ?? '' }, wb: v, wa: v, loss: 0, find: f, why: '', reply: [], line: [], me: null, level: null }); }
    // le bon coup de mon cours n'est pas toujours celui du moteur : la suite montrée est la sienne
    await Promise.all(moments.map(async m => { if (m.good && m.line[0] !== m.good.uci) { const g = new Chess(m.fen); if (tryMove(g, uciToObj(m.good.uci))) { const e = await evalOf(g.fen()); m.line = [m.good.uci, ...(e ? pvOf(e) : [])]; } } })); if (dead || my !== turn) return;
    for (const m of moments.filter(m => m.kind === 'found' || (m.good && !m.good.text))) Object.assign(m, await soon(why.get(m.i) ?? stakes(m.fen, m.good!.uci, m.wb, F.get(m.i)?.h ?? null), 2500) ?? {}); if (dead || my !== turn) return;
    const w = Math.round(W[W.length - 1]), hard = moments.filter(m => m.find != null && m.find < HARD).length, found = moments.filter(m => m.kind === 'found').length, told = [...H].filter(([i, h]) => first.has(i) && h?.length), hits = told.filter(([i, h]) => h![0].uci === first.get(i)).length, theo = Math.ceil(book / 2), G = moments.filter(m => m.kind === 'found' && (m.good!.text || m.menace || m.lure || does(m.fen, tryMove(new Chess(m.fen), m.san)!, true))).sort((a, b) => a.find! - b.find!).slice(0, 2), show = [...moments.filter(m => m.kind !== 'found'), ...G].sort((a, b) => (b.loss || 6 * (1 - b.find!)) - (a.loss || 6 * (1 - a.find!))).slice(0, 4).sort((a, b) => a.i - b.i);
    // ce qui a fondu sans faute : le bon coup qui revenait, et ce qu'il préparait
    const sl = slide(S, W, side, q => linesOf(E[q] ?? null), moments), end = game.fen(), sp = sl && !game.isGameOver() ? (game.turn() === side ? await evalOf(passed(end) || end, 15, 700) : E[S.length]) : null, wore = sl ? { s: sl, plan: sp?.best ? plan(end, side, sp.best, true) : '' } : undefined; if (sl?.pivot) { const g = new Chess(sl.pivot.fen), z = tryMove(g, uciToObj(sl.pivot.good!.uci)), e = z ? await evalOf(g.fen(), 15, 700) : null; sl.pivot.line = [sl.pivot.good!.uci, ...(e ? pvOf(e) : [])]; } if (dead || my !== turn) return;
    // un réflexe qui coûte entre dans ses pièges : il m'y ramènera
    const news = moments.map(m => learn(m, S, side)).filter((t): t is Trap => !!t && !met.has(t.id)); for (const t of news) met.set(t.id, true);
    const rec: BotRec = { t: Date.now(), key: it.fam.key, line: idOf(it), w, redo, ...(note ? { note } : {}), ...(met.size ? { met: [...met] } : {}), ...(news.length ? { learnt: news } : {}), guess: [hits, told.length], ...(aided.size ? { help: aided.size } : {}), ...(croise.length ? { idees: croise } : {}), side, sans: S.join(' '), ...(misses.length ? { miss: misses } : {}) };
    const fell = [...met.values()].some(x => x) ? true : met.size ? false : undefined; (store.state.nem ??= {})[rec.key] ??= rec.t; store.state.bot = [rec, ...(store.state.bot ?? [])].slice(0, KEEP); save(); markActive(); syncSoon(); k++;
    const ok = w >= 45; if (ok) SFX.done(); const host = document.createElement('div'); host.className = 'rl-host'; T.after(host); T.hidden = true;
    const nx = itemOf(it.mode === 'piege' ? 'cible' : it.mode, it.mode === 'choix' ? it.key : null) ?? it, mine1 = met1();
    const facts = [mine1 ? `${mine1[0]} : ${mine1[1] ? 'tombé' : 'évité'}.` : '', it.fam.exit != null ? `D'habitude, ${it.fam.exit}\u00a0%.` : '', told.length >= 5 ? `${hits} de tes ${told.length} coups devinés.` : '', aided.size ? `${aided.size} avec un conseil.` : ''].filter(Boolean).slice(0, /* trois coups à relire ou plus : la place est pour eux */ show.length > 2 ? 2 : 4);
    const un = mountRelecture(host, { side, sans: S, W: [...W.slice(0, -1), w], moments: show, wore, ideas, aim, level, known: taughtHere, face: ok && !fell ? 'grr' : fell ? 'grin' : 'smirk', jab: pique(ok && !fell ? 'gagne' : 'perdu', {}, base + k), next: it.mode === 'choix' ? 'Encore une' : 'Partie suivante', then: nx.mode === 'cible' ? nx.fam.name : '', facts, onNext: () => { it = nx; begin(); }, onEnd: () => { location.hash = back; }, head: sub => head(it.fam.name, sub || `${aimOf(it)}, partie relue`) }); leave = () => { un(); leave = () => { /* fermée */ }; };
  }
  let stopAll = () => { dead = true; leave(); try { board.destroy(); } catch { /* déjà fait */ } };
  $('#board', root).classList.add('mine'); begin();
  return () => stopAll();
}
