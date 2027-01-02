/**
 * Une explication se prouve avant de s'afficher. Chaque phrase est une affirmation, et chacune a son essai au moteur : ce que je perds est-il encore perdu
 * plus loin, et le bon coup l'évite-t-il vraiment ? sa menace est-elle réelle si je passe mon tour ? la reprise évidente, que donne-t-elle ? Ce qui ne
 * passe pas ne se dit pas. Aucun modèle de langue. Le moteur est donné par l'appelant : logique pure.
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from './chess';
import { forbidden } from './etsi';
import { balance } from './puzzle';
import { haul } from './reason';
import { advice, does, own, parried, passed, punish, said, type Moment } from './relecture';
import type { Color } from './types';

/** Mes chances dans une position, et la suite du moteur. */
export type Ask = (fen: string) => Promise<{ w: number; pv: string[] } | null>;
/** Ce qui coince, et le conseil. `tried` : les reprises essayées, avec ce qu'elles me laissent. */
export interface Proof { ko: string[]; ok: string[]; tried: { san: string; w: number }[] }
/** Un écart de chances qui compte ; une menace réelle. */
const COSTS = 8, REAL = 8, THREAT = 14;
const up = (t: string) => (/^[a-h](x[a-h])?[1-8]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1)), foe = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const walk = (fen: string, ucis: string[]) => { const c = new Chess(fen), F = [fen], S: Move[] = []; for (const u of ucis) { const m = tryMove(c, uciToObj(u)); if (!m) break; S.push(m); F.push(c.fen()); } return { F, S }; };
/** Les moments calmes d'une suite : la prise d'avant est réglée, la suivante ne commence pas. Le dernier coup connu n'en est un que s'il ne prend rien. */
const calms = (S: Move[]) => S.map((_, k) => k + 1).filter(k => (k < S.length ? !S[k].captured && !S[k - 1].san.includes('+') : !S[k - 1].captured && !S[k - 1].san.includes('+')));

/** Ce que `by` gagne pour de bon dans une suite : compté au calme, et encore là quand le moteur continue. `k` : combien de coups il a fallu. */
async function gain(fen: string, line: string[], by: Color, ask: Ask): Promise<{ what: string; n: number; k: number } | null> {
  let { F, S } = walk(fen, line.slice(0, 10)); if (!S.length) return null;
  const b0 = balance(fen, by), on = async () => { const more = await ask(F[F.length - 1]); if (more) { const w = walk(F[F.length - 1], more.pv.slice(0, 8)); F = [...F, ...w.F.slice(1)]; S = [...S, ...w.S]; } }; await on();
  // un pion se rend souvent plus tard : on regarde plus loin avant de le compter, et un pion lointain ne se dit pas
  if (Math.abs(balance(F[F.length - 1], by) - b0 - 1.5) < 1) await on();
  const C = calms(S).map(k => ({ k, n: balance(F[k], by) - b0 })); if (!C.length) return null;
  const end = Math.min(...C.slice(-2).map(c => c.n)); if (end < 1) return null;
  // le premier calme où un gain est là et ne repart plus ; un bien plus gros, s'il suit de près
  const L = C.filter((c, i) => c.n >= 1 && C.slice(i).every(x => x.n >= c.n - (c.n >= 3 ? 1.1 : .5))), at = L.find(c => c.k <= 6 && c.n >= end - 1 && c.n >= (L[0]?.n ?? 0) + 2) ?? L[0] ?? C[C.length - 1], what = haul(fen, F[at.k], by); return what && (at.n >= 2 || at.k <= 6) ? { what, n: at.n, k: at.k } : null;
}
/** Ce que `by` a gagné depuis `fen`, relu par une autre suite, qui part de `from` : un pion compté dans une seule suite est faux une fois sur cinq. */
async function again(fen: string, from: string, by: Color, ask: Ask): Promise<number | null> {
  let { F, S } = { F: [from], S: [] as Move[] }; for (let k = 0; k < 2; k++) { const e = await ask(F[F.length - 1]); if (!e) break; const w = walk(F[F.length - 1], e.pv.slice(0, 10)); F = [...F, ...w.F.slice(1)]; S = [...S, ...w.S]; }
  const C = S.length ? calms(S).slice(-3) : []; return C.length ? Math.min(...C.map(k => balance(F[k], by))) - balance(fen, by) : null;
}
/** Une attaque est réelle : si l'autre passe son tour, la pièce qui vient de jouer prend, et ça compte (près de 0 ou de 100 %, un écart se juge à ce qui reste). `sign` : 1 pour lui, -1 pour moi. */
async function bites(fen: string, from: string, w: number, sign: 1 | -1, ask: Ask): Promise<boolean> { const f = passed(fen), e = f ? await ask(f) : null, u = e?.pv[0], x = u ? tryMove(new Chess(f), uciToObj(u)) : null; return !!x && x.from === from && !!x.captured && sign * (w - e!.w) >= Math.min(REAL, .4 * (sign > 0 ? w : 100 - w)); }
const ATTACK = /attaque|cloue/, tidy = (t: string) => t.replace(/^Il /, '').replace(/ T(on|a) [^.]* cloue\.$/, '').replace(/\.$/, '');

/** Ce qui suit une de mes reprises `x`, compté depuis avant mon erreur : le coup qui fait mal, à deux coups au plus, sinon ce que j'ai perdu au bout. */
async function hurts(m: Moment, f1: string, x: Move, pv: string[], ask: Ask): Promise<string> {
  const c = new Chess(f1), he = foe(x.color); tryMove(c, x.san); const r = pv[0] ? tryMove(c, uciToObj(pv[0])) : null; if (!r) return ''; const S = said(r.san, he); if (c.isCheckmate()) return `${S} fait mat`;
  // il prend plus qu'un pion, et je ne peux pas rendre la pareille : c'est ça qu'il faut voir
  const V: Record<string, number> = { n: 3, b: 3, r: 5, q: 9 }, even = pv[1]?.slice(2, 4) === r.to && (V[r.captured ?? ''] ?? 0) <= (V[r.piece] ?? 1);
  if (r.captured && r.captured !== 'p' && r.to !== x.to && !even) return `${S} prend ${own(r.captured, true)} ${r.to}`;
  const P = punish(m.fen, m.san, [m.reply[0], uciOf(x), ...pv]), Q = P.key === 2 || P.key === 4 ? { k: P.key - 2, s: P.steps[P.key] } : (({ key, steps }) => (key === 0 || key === 2 ? { k: key, s: steps[key] } : null))(punish(f1, x.san, pv));
  if (Q) { const t = tidy(Q.s.text); return Q.k ? `${S}, puis ${said(Q.s.san, he)} ${t}` : `${S} ${t}`; }
  const y = pv[1] ? tryMove(c, uciToObj(pv[1])) : null, home = (x.color === 'w' ? /[KQ]/ : /[kq]/).test(f1.split(' ')[2]);
  if (r.san.includes('+') && y?.piece === 'k' && !y.captured && home) return `${S} chasse ton roi, qui ne pourra plus roquer`;
  const G = await gain(m.fen, [m.uci, m.reply[0], uciOf(x), ...pv], he, ask); return G ? `${S} suit, et tu perds ${G.what}` : '';
}
const withA = (m: Move) => `avec ${m.piece === 'k' ? 'ton roi' : own(m.piece, true)}`;
/** « Et si je reprends ? » : chaque façon de reprendre, essayée. `best` : la reprise est aussi ma moins mauvaise réponse ; `back` : je peux reprendre sans objection. */
async function retake(m: Moment, f: string, r: Move, ask: Ask): Promise<{ text: string; tried: Proof['tried']; best: boolean; back: boolean }> {
  const c = new Chess(f), L = (c.moves({ verbose: true }) as Move[]).filter(x => x.to === r.to && !!x.captured && (!x.promotion || x.promotion === 'q')), tried: Proof['tried'] = [], best = L.some(x => uciOf(x) === m.reply[1]), none = { text: '', tried, best, back: best };
  if (!L.length) { const q = (c.attackers(r.to as never, c.turn()) as string[]).find(s => c.get(s as never)!.type !== 'k'), t = q ? /^(.*cloué)e? : .* (s[ao]n? \S+ \S+) prend ton roi\.$/.exec(forbidden(f, q, r.to)) : null, fem = q && 'rq'.includes(c.get(q as never)!.type); return { ...none, text: t ? `Tu ne peux pas reprendre : ${t[1].charAt(0).toLowerCase()}${t[1].slice(1)}${fem ? 'e' : ''} par ${t[2]}.` : '' }; }
  // la moins chère d'abord : c'est celle qu'on a en tête
  const V = 'pnbrqk', R: { m: Move; w: number; why: string }[] = []; for (const x of L.sort((a, b) => V.indexOf(a.piece) - V.indexOf(b.piece)).slice(0, 3)) { const g = new Chess(f); tryMove(g, x.san); if (g.isCheckmate()) return none; const e = g.isGameOver() ? { w: 50, pv: [] } : await ask(g.fen()); if (!e) return none; tried.push({ san: x.san, w: e.w }); R.push({ m: x, w: e.w, why: await hurts(m, f, x, e.pv, ask) }); }
  // une reprise qui marche : il n'y a pas d'objection, et surtout rien à prétendre
  if (R.some(x => m.wb - x.w < COSTS)) return { ...none, back: true };
  const fall = (x: { w: number }) => `tu tombes à ${Math.round(x.w)} %`, far = (t: string) => / suit, et tu perds /.test(t);
  if (R.length === 1) { const x = R[0]; return x.why && !(best && far(x.why)) ? { ...none, text: `Si tu reprends, ${x.why}.` } : best ? none : { ...none, text: 'Reprendre ne suffit pas.' }; }
  if (R.every(x => !x.why)) return { ...none, text: 'Reprendre ne suffit pas.' };
  // deux reprises : chacune sa réponse, en plus court
  const D = R.slice(0, 2).map(x => ({ ...x, why: x.why.replace(/ et (attaque|fait échec|cloue).*$/, '') })); if (D[0].why && D[0].why === D[1].why) return { ...none, text: `Si tu reprends, ${D[0].why}.` };
  return { ...none, text: `Tu reprends ${withA(D[0].m)} ? ${up(D[0].why || fall(D[0]))}.\n${D[1].m.piece === D[0].m.piece ? `Avec l'autre` : up(withA(D[1].m))} ? ${up(D[1].why || fall(D[1]))}.` };
}
/** Sa réponse, et ce qu'elle fait vraiment : une attaque qui ne menace rien ne se dit pas. `took` : la case où je venais de prendre ; `back` : je reprends ; `tell` : le dire. */
async function answer(f: string, r: Move, w: number, took: string, back: boolean, tell: boolean, ask: Ask): Promise<string> {
  const g = new Chess(f); tryMove(g, r.san); const d = does(f, r, false), S = said(r.san, r.color); if (/mat\b/.test(d)) return `Il répond ${S} : il ${d}.`;
  let t = d; if (ATTACK.test(d) && (back || (!g.isCheck() && !(await bites(g.fen(), r.to, w, 1, ask))))) t = r.captured ? `prend ${own(r.captured, true)} ${r.to}` : '';
  if (back) t = t.replace(/ et fait échec$/, ''); if (took === r.to) t = t.replace(/^prend t(on|a) \S+ \S+/, 'reprend'); return `Il répond ${S}${t ? ` : il ${t}${back && tell ? ', et tu reprends' : ''}` : ''}.`;
}
/** Le bon coup retire de sa case la pièce que la punition visait. */
function leaves(m: Moment, good: Move, lines: string[][]): string {
  if (good.piece === 'k') return ''; const he = foe(good.color);
  for (const L of lines) { const { F, S } = walk(m.fen, L); for (let k = 1; k < Math.min(S.length, 6); k += 2) { const c = new Chess(F[k + 1]), p = c.get(good.from as never), moved = S.slice(0, k).some(x => x.from === good.from); if (moved) break;
      if (S[k].to === good.from && S[k].captured) return `${said(good.san, good.color)} sort ${own(good.piece, true)} de ${good.from}, où ${said(S[k].san, he)} ${'rq'.includes(good.piece) ? 'la' : 'le'} prenait.`;
      if (p && p.type !== 'p' && (c.attackers(good.from as never, he) as string[]).includes(S[k].to) && !(new Chess(m.fen).attackers(good.from as never, he) as string[]).includes(S[k].from)) return `${said(good.san, good.color)} sort ${own(good.piece, true)} de ${good.from}, où ${said(S[k].san, he)} l'attaquait.`; } }
  return '';
}

/** L'explication d'une erreur, phrase par phrase. Rien de prouvé : la mesure seule, qui est toujours vraie. */
export async function prove(m: Moment, engine: Ask): Promise<Proof | null> {
  // une position n'est demandée qu'une fois : sur un téléphone, chaque essai compte
  const seen = new Map<string, ReturnType<Ask>>(), ask: Ask = fen => seen.get(fen) ?? seen.set(fen, engine(fen)).get(fen)!;
  const a = new Chess(m.fen), me = a.turn() as Color, he = foe(me); const bad = tryMove(a, m.san); if (!bad || !m.reply[0]) return null; const f = a.fen(), r = tryMove(a, uciToObj(m.reply[0])); if (!r) return null;
  const f1 = a.fen(), good = m.good ? tryMove(new Chess(m.fen), uciToObj(m.good.uci)) : null, line = good && m.line[0] === m.good!.uci ? m.line : good ? [m.good!.uci] : [], mine = [m.uci, ...m.reply];
  const mate = a.isCheckmate(), [lost, paid, won, still] = [mate ? null : await gain(m.fen, mine, he, ask), !mate && line.length ? await gain(m.fen, line, he, ask) : null, line.length ? await gain(m.fen, line, me, ask) : null, mate ? null : await gain(m.fen, mine, me, ask)];
  // perdu aussi avec le bon coup : ce n'est pas la raison. Gagné aussi avec le mien : je n'ai rien raté
  let loss = lost && lost.n - (paid?.n ?? 0) >= 1 ? lost : null, miss = won && won.n - (still?.n ?? 0) >= 1 ? won : null;
  // une petite perte, ou un gain raté, se recompte par une autre suite : s'il n'y est plus, il ne se dit pas
  const after = good ? walk(m.fen, [m.good!.uci]).F[1] : '', no = (n: number | null) => n != null && n < 1;
  if (loss && loss.n < 3) { const [x, y] = [await again(m.fen, f1, he, ask), after ? await again(m.fen, after, he, ask) : null]; if (no(x) || (x != null && y != null && x - y < 1)) loss = null; }
  if (miss && no(await again(m.fen, after, me, ask))) miss = null;
  const ok = await counsel(m, good, line, miss, mine, ask);
  if (mate) return { ko: [`Il répond ${said(r.san, he)} : c'est mat.`], ok, tried: [] };
  if (/^(Mat en|C'est mat)/i.test(m.good?.text ?? '') && m.wa > 20) return { ko: ['Tu avais mieux : un mat.'], ok, tried: [] };
  // le tort est ce que je laisse passer, quand sa réponse ne me prend rien ; un pion seul n'explique pas une grosse chute
  if (miss && !loss && (!/^(un|deux|trois) pions?$/.test(miss.what) || !r.captured || m.loss < 20)) return { ko: [`Tu avais mieux : gagner ${miss.what}.`], ok, tried: [] };
  const T = r.captured ? await retake(m, f1, r, ask) : null, P = punish(m.fen, m.san, m.reply), ko = [await answer(f, r, m.wa, bad.captured ? bad.to : '', !!T && (T.best || T.back), !T?.text, ask)], K = P.key >= 2 ? P.steps[P.key] : null, head = loss?.what.split(' contre ')[0] ?? '', NOUN: Record<string, string> = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame' };
  // la prise se voit sur l'échiquier : la place va à la reprise, une ligne chacune
  if (T?.text) ko.splice(0, 1, /mat\b/.test(ko[0]) ? ko[0] : `Il répond ${said(r.san, he)}.`, ...T.text.split('\n')); else if (K && P.key === 2 && loss) ko.push(`Puis ${said(K.san, he)} ${tidy(K.text)}.`); else if (K?.m.captured && loss && P.key < loss.k && head.includes(NOUN[K.m.captured])) ko.push(`Plus loin, ${said(K.san, he)} prend ${own(K.m.captured, true)} ${K.m.to}.`);
  const told = ko.join(' '), mated = /mate (au coup suivant|en \d+ coups)/.exec(m.why)?.[1];
  if (mated && m.wa < 3) ko.push(`Il te mate ${mated}.`); else if (loss) { if (!/ tu perds /.test(told)) ko.push(`${T?.text && !T.best ? 'Sinon, tu' : loss.k > 5 && !/^Plus loin/.test(ko[1] ?? '') ? 'Au bout de la suite, tu' : 'Tu'} perds ${loss.what}.`); else if (!T?.best) ko.push(`Sinon, tu perds ${loss.what}.`); }
  else if (!/mat\b/.test(told) && (!T?.text || T.text === 'Reprendre ne suffit pas.')) ko.push(`Ta position baisse : ${Math.round(m.wb)} % avant, ${Math.round(m.wa)} % après.`);
  return { ko, ok, tried: T?.tried ?? [] };
}
const VAGUE = /tient la position|sort t(on|a) |prend de l'espace|sur (une|la) colonne|règle la tension|échange s/;
/** Le bon coup et sa raison : un gain qui reste, une menace réelle, une pièce vraiment en danger, ce qu'il empêche. Sinon, ce qu'il garde. */
async function counsel(m: Moment, good: Move | null, line: string[], won: { what: string } | null, bad: string[], ask: Ask): Promise<string[]> {
  if (!good || !m.good) return []; const S = said(good.san, good.color), g = new Chess(m.fen); tryMove(g, good.san); if (g.isCheckmate()) return [`${S} : c'est mat.`]; if (/^(Mat en|C'est mat)/i.test(m.good.text)) return advice(m);
  const d = does(m.fen, good, true), hit = line[2] ? tryMove(walk(m.fen, line.slice(0, 2)).S.length === 2 ? new Chess(walk(m.fen, line.slice(0, 2)).F[2]) : new Chess(), uciToObj(line[2])) : null;
  // ce qu'il attaque : vrai si la pièce prend au coup d'après, ou prendrait si l'autre passait
  const real = !ATTACK.test(d) || (hit?.from === good.to && !!hit.captured) || (!g.isCheck() && await bites(g.fen(), good.to, m.wb, -1, ask)) ? d : good.captured ? `prend ${own(good.captured, false)} ${good.to}` : '';
  if (won) return [real && !VAGUE.test(real) ? `${S} ${real}. Tu gagnes ${won.what}.` : `${S} gagne ${won.what}.`];
  const t = /^(Tu gagnes|Ton pion va)/i.test(m.good.text) ? '' : advice(m)[0] ?? '', f = passed(m.fen), e = f ? await ask(f) : null, menace = e?.pv[0] && m.wb - e.w >= THREAT ? e.pv[0] : null;
  const need = /(?:défend|garde) t(?:on|a) \S+ ([a-h][1-8])/.exec(t)?.[1] ?? (/met t(on|a) \S+ à l'abri/.test(t) && good.piece !== 'k' ? good.from : ''), aimed = (q: string) => e?.pv[0]?.slice(2, 4) === q || bad.some((u, k) => k % 2 === 1 && k < 6 && u.slice(2, 4) === q);
  if (t && !VAGUE.test(t)) { if (need ? aimed(need) : !ATTACK.test(t) || ATTACK.test(real)) return [t]; }
  const out = leaves(m, good, [bad]); if (out) return [out]; if (menace && /prend|attaque|mat\b/.test(does(f, tryMove(new Chess(f), uciToObj(menace))!, false))) { const p = parried({ ...m, menace }); if (p.length > 1) return p; }
  return [real && !VAGUE.test(real) ? `${S} ${real}.` : `${S} garde ${Math.round(m.wb)} %.`];
}
