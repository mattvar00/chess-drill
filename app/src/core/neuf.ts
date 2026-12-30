/**
 * Trouver seul une erreur qui revient, et l'expliquer. Le même geste (« …Bd7 »), dans la même ouverture, dans au moins trois parties
 * et à une semaine d'écart au moins, qui coûte presque à chaque fois. Une gaffe isolée n'en est pas une.
 * On ne la garde que si elle a un sens : la même raison, ou le même meilleur coup, dans la moitié des cas au moins. Sinon c'est du hasard.
 * Les raisons sont lues sur l'échiquier, dans la réponse du moteur : aucun modèle de langue, donc rien d'inventé (core/redire.ts peut ensuite les redire). Logique pure.
 */
import { Chess, tryMove, uciToObj, type Move } from './chess';
import type { Idea, Lesson, Step } from './lecons';
import { myWpOf } from './suivi';
import type { Color, Game } from './types';

export const COST = 5, FROM = 4, TO = 30, MIN = 3, RATE = .55, SPAN = 7 * 86400, FRESH = 45 * 86400;
export interface Hit { g: Game; i: number; loss: number }
export interface Found { key: string; move: string; hits: Hit[]; n: number }
/** Un coup réduit à la pièce et sa case d'arrivée : « Nbd7 » et « Nd7 » sont le même geste. */
export const gesture = (san: string) => { const s = san.replace(/[+#]/g, ''), m = /^([NBRQK]?)[a-h]?[1-8]?x?([a-h][1-8])/.exec(s); return m ? m[1] + m[2] : s; };

/** Les gestes qui coûtent encore et encore. `known` : une leçon parle déjà de ce coup-là. */
export function repeated(games: Game[], keyOf: (g: Game) => string, known: (g: Game, i: number) => boolean, now: number): Found[] {
  const G = new Map<string, Found & { ids: Set<string>; old: number }>();
  for (const g of games) { const my = myWpOf(g); if (g.tc !== 'rapid' || !my) continue; const key = keyOf(g); if (key.startsWith('Autres')) continue; const seen = new Set<string>();
    for (let i = FROM + (g.color === 'w' ? 0 : 1); i < Math.min(TO, g.sans.length, my.length - 1); i += 2) { const move = gesture(g.sans[i]), id = `${key}:${move}`; if (seen.has(move)) continue; seen.add(move);
      const f = G.get(id) ?? G.set(id, { key, move, hits: [], n: 0, ids: new Set(), old: 0 }).get(id)!; f.n++; const loss = my[i] - my[i + 1];
      if (loss >= COST) { f.hits.push({ g, i, loss }); if (known(g, i)) f.old++; } } }
  return [...G.values()].map(f => ({ ...f, hits: f.hits.sort((a, b) => a.g.t - b.g.t) }))
    .filter(f => f.hits.length >= MIN && f.hits.length / f.n >= RATE && f.old * 2 < f.hits.length && f.hits[f.hits.length - 1].g.t - f.hits[0].g.t >= SPAN && now - f.hits[f.hits.length - 1].g.t < FRESH)
    .sort((a, b) => b.hits.length ** 2 / b.n - a.hits.length ** 2 / a.n).map(({ key, move, hits, n }) => ({ key, move, hits, n }));
}

/* ---------- la raison ---------- */
const NOM: Record<string, string> = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' }, VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
const fem = (t: string) => t === 'r' || t === 'q', ton = (t: string) => (fem(t) ? 'ta ' : 'ton ') + NOM[t], son = (t: string) => (fem(t) ? 'sa ' : 'son ') + NOM[t], cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w'), at = (c: Chess, s: string) => c.get(s as never) as { type: string; color: Color } | undefined;
const told = (san: string, c: Color) => (c === 'b' ? '…' : '') + san.replace(/[+#]$/, '');
const mid = (s: string) => Math.max(Math.abs(s.charCodeAt(0) - 100.5), Math.abs(+s[1] - 4.5));
const attacks = (c: Chess, from: string, to: string, by: Color) => (c.attackers(to as never, by) as string[]).includes(from);
const SQ = [...'abcdefgh'].flatMap(f => [...'12345678'].map(r => f + r));
/** Le matériel, de mon côté. */
const mat = (c: Chess, me: Color) => SQ.reduce((n, s) => { const p = at(c, s); return p && p.type !== 'k' ? n + (p.color === me ? VAL[p.type] : -VAL[p.type]) : n; }, 0);
const goods = (n: number) => (n >= 9 ? 'ta dame' : n >= 5 ? 'une tour' : n >= 3 ? 'une pièce' : n === 2 ? 'deux pions' : 'un pion');

/** Pourquoi ce coup coûte : chaque raison est vérifiée dans la réponse `reply` (la suite du moteur après le coup). */
export function reasons(fen: string, san: string, reply: string[]): Map<string, string> {
  const R = new Map<string, string>(), a = new Chess(fen), me = a.turn() as Color, he = other(me), b = new Chess(fen), m = tryMove(b, san); if (!m) return R;
  const F = told(m.san, me), pos = [b], seq: Move[] = [];
  for (const u of reply.slice(0, 7)) { const c = new Chess(pos[pos.length - 1].fen()), x = tryMove(c, uciToObj(u)); if (!x) break; seq.push(x); pos.push(c); }
  // ma pièce chassée : une pièce moins chère l'attaque, et elle repart
  if ('nbq'.includes(m.piece)) { for (const k of [0, 2]) { const x = seq[k], y = seq[k + 1]; if (!x || at(pos[k], m.to)?.color !== me) break;
      if (VAL[x.piece] < VAL[m.piece] && attacks(pos[k + 1], x.to, m.to, he) && y?.from === m.to) { R.set('chassée', `En ${m.to}, ${ton(m.piece)} se fait chasser par ${told(x.san, he)} et doit repartir. Tu perds un temps.`); break; } }
    if (!R.size && m.piece === 'n' && !m.captured) { const d = new Chess(b.fen()), x = (d.moves({ verbose: true }) as Move[]).find(x => { if (x.piece !== 'p' || x.captured) return false; const e = new Chess(b.fen()); tryMove(e, x.san); return attacks(e, x.to, m.to, he) && !(e.attackers(x.to as never, me) as string[]).length; });
      if (x) R.set('chassée', `En ${m.to}, ton cavalier peut être chassé par ${told(x.san, he)}.`); } }
  if (m.piece === 'n' && (me === 'w' ? +m.to[1] < +m.from[1] : +m.to[1] > +m.from[1]) && mid(m.to) > mid(m.from)) R.set('recul', `${F} éloigne ton cavalier du centre : il était mieux en ${m.from}.`);
  // ce que ma pièce gardait
  if (m.piece !== 'p') for (const s of SQ) { const p = at(a, s); if (!p || p.color !== me || p.type !== 'p' || !'cdef'.includes(s[0]) || !attacks(a, m.from, s, me) || attacks(b, m.to, s, me)) continue;
    const k = [0, 2].find(k => seq[k] && (seq[k].to === s || attacks(pos[k + 1], seq[k].to, s, he))); if (k != null) { R.set('garde', `${cap(ton(m.piece))} ne garde plus ton pion ${s}, et il l'attaque avec ${told(seq[k].san, he)}.`); break; } }
  // mon fou poursuivi par ses pions
  for (const s0 of SQ) { const p = at(a, s0); if (!p || p.color !== me || p.type !== 'b') continue; let s = m.from === s0 ? m.to : s0; const by: string[] = [];
    seq.forEach((x, k) => { if (k % 2 === 0) { if (x.piece === 'p' && attacks(pos[k + 1], x.to, s, he)) by.push(told(x.san, he)); } else if (x.from === s) s = x.to; });
    if (by.length >= 2) { R.set('traque', `Ses pions chassent ton fou : ${by.slice(0, 2).join(' puis ')}. Il gagne des coups.`); break; } }
  // ce qu'il gagne, compté quand la suite est calme
  let k = Math.min(6, seq.length); while (k > 1 && seq[k - 1]?.captured) k--;
  const lost = mat(a, me) - mat(pos[k], me); if (seq[0] && lost >= 1 && k >= 2) R.set(`prise ${gesture(seq[0].san)}`, `Il répond ${told(seq[0].san, he)}, et tu perds ${goods(lost)}.`);
  return R;
}
/** À quoi sert le bon coup, en une phrase. */
export function purpose(fen: string, uci: string, reply: string[] = []): string {
  const a = new Chess(fen), me = a.turn() as Color, he = other(me), b = new Chess(fen), m = tryMove(b, uciToObj(uci)); if (!m) return ''; const F = told(m.san, me);
  const r = reply[0]; if (m.captured && r?.slice(0, 2) === m.to && at(a, r.slice(2, 4))?.color === me) return `${F} prend ${son(m.captured)} ${m.to}, qui allait prendre ${ton(at(a, r.slice(2, 4))!.type)} ${r.slice(2, 4)}.`;
  if (m.san.startsWith('O-O')) return `${F} met ton roi à l'abri.`;
  const hit = SQ.find(s => { const p = at(b, s); return p && p.color === he && p.type !== 'k' && VAL[p.type] > VAL[m.piece] && attacks(b, m.to, s, me) && !attacks(a, m.from, s, me); });
  if (hit) return `${F} attaque ${son(at(b, hit)!.type)} ${hit}.`;
  const save = SQ.find(s => { const p = at(b, s); return p && p.color === me && s !== m.to && p.type !== 'k' && (a.attackers(s as never, he) as string[]).length > 0 && attacks(b, m.to, s, me) && !attacks(a, m.from, s, me) && (a.attackers(s as never, he) as string[]).length >= (a.attackers(s as never, me) as string[]).length; });
  if (save) return `${F} défend ${ton(at(b, save)!.type)} ${save}.`;
  if ((a.attackers(m.from as never, he) as string[]).some(s => VAL[at(a, s)!.type] < VAL[m.piece])) return `${F} met ${ton(m.piece)} à l'abri.`;
  if (m.captured) return m.piece === 'p' || m.captured === 'p' ? `${F} règle la tension au centre.` : `${F} échange ${son(m.captured)} ${m.to}.`;
  if (m.piece === 'n' && 'de'.includes(m.to[0]) && '45'.includes(m.to[1])) return `${F} place ton cavalier au centre.`;
  if ('nb'.includes(m.piece) && m.from[1] === (me === 'w' ? '1' : '8')) return `${F} sort ${ton(m.piece)}.`;
  if (m.piece === 'r' && m.from[0] !== m.to[0]) { const on = (x: Color) => [...'2345678'].some(r => { const p = at(a, m.to[0] + r); return p?.type === 'p' && p.color === x; }); if (!on(me)) return `${F} met ta tour sur ${on(he) ? 'une colonne à demi ouverte' : 'une colonne ouverte'}.`; }
  const push = m.piece === 'p' ? SQ.find(s => { const p = at(b, s); return p?.color === he && attacks(b, m.to, s, me); }) : undefined; if (push) return `${F} attaque ${son(at(b, push)!.type)} ${push}.`;
  return m.piece === 'p' && (me === 'w' ? +m.to[1] >= 5 : +m.to[1] <= 4) ? `${F} prend de l'espace.` : '';
}

/** La règle, quand le bon coup change d'une partie à l'autre. */
const ruleOf = (cause: string, M: string, why: string) => cause === 'chassée' ? `Avant ${M}, regarde si une pièce moins chère peut attaquer la tienne.` : cause === 'recul' ? 'Ton cavalier est bien au centre : ne le recule pas sans raison.' : cause === 'garde' ? `Avant ${M}, regarde ce que ta pièce défendait.` : cause === 'traque' ? `Avant ${M}, prévois une case pour ton fou.` : `Avant ${M}, regarde s'il peut répondre ${/répond ([^\s,]+)/.exec(why)?.[1] ?? cause.replace('prise ', '')}.`;

/* ---------- la leçon ---------- */
/** Ce que dit le moteur : la meilleure suite avant mon coup, les coups qui la valent, et sa réponse après. */
export interface Lines { best: string[]; good: string[]; reply: string[] }
const PTS = { W: 100, D: 50, L: 0 }, day = (g: Game) => new Date(g.t * 1000).toISOString().slice(0, 10), long = (g: Game) => new Date(g.t * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^1 /, '1er ');
const sanLine = (fen: string, ucis: string[]) => { const c = new Chess(fen), out: string[] = []; for (const u of ucis) { const m = tryMove(c, uciToObj(u)); if (!m) break; out.push(m.san); } return out; };
const signs = (g: Game, n: number): Step['e'] => { const o: NonNullable<Step['e']> = {}; if (g.wp) for (let i = 0; i < n; i++) { const d = Math.floor((g.wp[i] - g.wp[i + 1]) * (i % 2 ? -1 : 1)); if (d >= COST) o[i + 1] = [d >= 20 ? '??' : d >= 10 ? '?' : '?!', d]; } return Object.keys(o).length ? o : undefined; };
export const newKey = (f: Pick<Found, 'key' | 'move'>) => `${f.key.slice(0, -2)}: ${f.move}${f.key.slice(-2)}`;

/** La leçon d'une erreur qui revient, ou rien si ses exemples n'ont pas la même raison. */
export function lessonFrom(f: Found, lines: (h: Hit) => Lines | null, taught: (key: string, better: string) => boolean = () => false): Lesson | null {
  const me: Color = f.key.endsWith('|0') ? 'w' : 'b';
  const X = f.hits.flatMap(h => { const L = lines(h); if (!L?.best.length) return []; const c = new Chess(); for (const s of h.g.sans.slice(0, h.i)) tryMove(c, s); const fen = c.fen(), opts = [...new Set([L.best[0], ...L.good])];
    return [{ h, L, fen, why: reasons(fen, h.g.sans[h.i], L.reply), sans: opts.map(u => sanLine(fen, [u])[0] ?? ''), opts: opts.map(u => gesture(sanLine(fen, [u])[0] ?? '')) }]; });
  if (X.length < MIN) return null;
  const count = (l: string[][]) => { const m = new Map<string, number>(); for (const x of l) for (const k of new Set(x)) if (k) m.set(k, (m.get(k) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0] as [string, number] | undefined; };
  const cause = count(X.map(x => [...x.why.keys()])), better = count(X.map(x => x.opts.filter(o => o !== f.move))), half = (n?: number) => !!n && n >= MIN && n * 2 >= X.length;
  const byCause = half(cause?.[1]), byMove = half(better?.[1]); if ((!byCause && !byMove) || (byMove && taught(f.key, better![0]))) return null;
  const same = X.filter(x => (byCause && x.why.has(cause![0])) || (byMove && x.opts.includes(better![0]))), M = told(f.move, me), Y = byMove ? told(count(X.map(x => x.sans.filter(z => gesture(z) === better![0])))![0], me) : '', avg = Math.round(X.reduce((n, x) => n + x.h.loss, 0) / X.length);
  if (avg < 6) return null;   // un geste qui ne coûte presque rien ne mérite pas une leçon
  const reason = byCause ? same.filter(x => x.why.has(cause![0])).pop()!.why.get(cause![0])! : '';
  // deux exemples au plus, les plus récents ; pour chacun, ce qui coince, puis le bon coup à trouver
  const s: Step[] = same.slice(-2).reverse().flatMap((x): Step[] => { const { h } = x, hist = h.g.sans.slice(0, h.i).join(' '), g: Step['g'] = [day(h.g), PTS[h.g.res], h.g.opp, h.g.id], my = myWpOf(h.g)!, e = signs(h.g, h.i + 1), c = new Chess(x.fen), p = tryMove(c, h.g.sans[h.i])!;
    const good = byMove && x.opts.includes(better![0]) ? [x.L.best[0], ...x.L.good].find(u => gesture(sanLine(x.fen, [u])[0] ?? '') === better![0])! : x.L.best[0], best = good === x.L.best[0] ? sanLine(x.fen, x.L.best.slice(0, 3)) : sanLine(x.fen, [good]);
    return [{ h: hist, g, m: [p.san, ...sanLine(c.fen(), x.L.reply.slice(0, 3))].join(' '), a: [[p.from + p.to, 'ko']], k: 'ko', t: `Ta partie du ${long(h.g)}. ${(byCause ? x.why.get(cause![0]) : '') || [...x.why.values()][0] || `Tu joues ${told(p.san, me)}, il répond ${told(sanLine(c.fen(), x.L.reply.slice(0, 1))[0] ?? '', other(me))}.`} Tes chances passent de ${Math.round(my[h.i])} à ${Math.round(my[h.i + 1])} %.`, e },
      { h: hist, g, m: best.join(' '), a: [[good.slice(0, 4), 'ok']], k: 'ok', t: purpose(x.fen, good, x.L.reply) ? `Le bon coup : ${purpose(x.fen, good, x.L.reply)}` : `Le bon coup était ${told(best[0], me)}.`, q: [...new Set([x.L.best[0], ...x.L.good])].filter(u => u.slice(0, 4) !== p.from + p.to), e: signs(h.g, h.i) }]; });
  // le bon coup supprime la pièce qui punit le mauvais : la règle peut dire pourquoi
  const use = byMove ? same.map(x => purpose(x.fen, [x.L.best[0], ...x.L.good].find(u => gesture(sanLine(x.fen, [u])[0] ?? '') === better![0]) ?? x.L.best[0], x.L.reply)).filter(Boolean) : [], fix = use.filter(t => t.includes('qui allait prendre')), why = reason || (fix.length * 2 >= same.length ? fix : use).slice(-1)[0] || '';
  if (!why) return null;   // une règle dit toujours pourquoi : sans raison, pas de leçon
  const idea: Idea = { h: byMove ? `${M} au lieu de ${Y}` : `${M} te coûte cher`, i: `Dans cette ouverture, tu as joué ${M} dans ${f.n} parties. Dans ${f.hits.length} d'entre elles, il t'a coûté cher : ${avg} % de chances de gagner en moyenne. ${reason}`.replace(/ {2,}/g, ' ').trim(), n: `${f.hits.length} sur ${f.n}`,
    r: byMove ? (fix.length * 2 >= same.length ? `Joue ${Y} avant ${M}.` : `Avant ${M}, regarde ${Y}.`) : ruleOf(cause![0], M, reason), ...(why ? { w: why } : {}), s, p: same.map(x => [day(x.h.g), PTS[x.h.g.res], x.h.g.sans.slice(0, x.h.i + 1).join(' '), x.h.g.id]) };
  return { t: `Une erreur qui revient : ${M}`, i: [idea], b: [], since: f.hits[f.hits.length - 1].g.t };
}
