/**
 * Relire une partie contre mon Némésis comme une leçon : ce qui coince, le conseil, la règle à retenir, et pourquoi j'ai joué ça. « Prévu » ne sert
 * que s'il change quelque chose : un coup que ma copie joue souvent est un réflexe, il reviendra dans mes parties, donc le Némésis le rejoue ;
 * un coup rare est un accident, on passe. Des règles, aucun modèle de langue : tout se lit sur l'échiquier ou dans la suite du moteur. Logique pure.
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from './chess';
import type { Trap } from './nemesis';
import { threat } from './calm';
import { causeRule, gesture, purpose, reasons } from './neuf';
import { whatMove } from './review';
import type { Color } from './types';

/** Un coup qui a compté. `reply` : la suite du moteur après mon coup ; `line` : après le bon ; `me`, `level` : la part de fois où ma copie, et les joueurs de mon niveau, le jouent. */
export interface Moment {
  i: number; kind: 'miss' | 'slip' | 'found'; fen: string; prev: Move | null; san: string; uci: string; good: { uci: string; san: string; text: string } | null;
  wb: number; wa: number; loss: number; find: number | null; why: string; reply: string[]; line: string[]; me: number | null; level: number | null;
}
const REFLEX = .35, RARE = .1, dot = (t: string) => (t && !/[.!?]$/.test(t) ? t + '.' : t);
const tenth = (p: number) => Math.max(1, Math.min(9, Math.round(p * 10)));
export const isReflex = (m: Moment) => m.kind !== 'found' && (m.me ?? 0) >= REFLEX;
/** Le nom d'un piège : le camp et la position, comme dans nemesis/livrer.py. */
export const trapId = (side: Color, fen: string) => `${side}:${fen.split(' ').slice(0, 3).join(' ')}`;
/** « 11…Bh5 ». */
export const at = (i: number, san: string) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}${san}`;
export const sanLine = (fen: string, ucis: string[], n = 9) => { const c = new Chess(fen), out: string[] = []; for (const u of ucis.slice(0, n)) { const m = tryMove(c, uciToObj(u)); if (!m) break; out.push(m.san); } return out; };

/** Pourquoi je joue ce coup, et ce que ça change. Vide quand il n'y a rien d'utile à dire. */
export function habit(m: Moment): string {
  if (m.kind === 'found' || m.me == null) return ''; const lv = m.level;
  if (m.me >= REFLEX) return `Un réflexe chez toi : ${tenth(m.me)} fois sur 10${lv != null && m.me - lv >= .15 ? `, contre ${lv < .05 ? 'presque jamais' : tenth(lv)} à ton niveau` : lv != null && lv >= REFLEX ? ', comme beaucoup de joueurs à ton niveau' : ''}. Je te ramènerai ici.`;
  return m.me < RARE ? 'Tu joues rarement ce coup : plutôt un accident qu\'une habitude.' : '';
}
const SQUARE = /^[a-h](x[a-h])?[1-8]/, up = (t: string) => (SQUARE.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1)), NOM: Record<string, string> = { p: 'pion', n: 'cavalier', b: 'fou', r: 'tour', q: 'dame', k: 'roi' };
const own = (t: string, me: boolean) => `${'rq'.includes(t) ? (me ? 'ta' : 'sa') : me ? 'ton' : 'son'} ${NOM[t]}`;
/**
 * Ce que fait un coup, sans sujet : « prend ton pion d4 et attaque ta dame ». Vide quand il n'y a rien de concret : on ne remplit pas.
 * `me` : c'est mon coup.
 */
export function does(fen: string, m: Move, me: boolean): string {
  if (m.san.startsWith('O-O')) return `met ${own('k', me)} à l'abri`; const w = whatMove(fen, m, me), out: string[] = [];
  const foe = (t: string) => t.replace(/, qui n'est pas défendue?/, '').replace(/(l'|le |la )(pion|cavalier|fou|tour|dame|roi)( en ([a-h][1-8]))?/g, (_, _a, n, _b, sq) => `${own(Object.keys(NOM).find(k => NOM[k] === n)!, !me)}${sq ? ` ${sq}` : ''}`);
  if (m.captured) out.push(`prend ${own(m.captured, !me)} ${m.to}`);
  for (const t of w.bits) { if (t === 'échec et mat') return 'fait mat'; if (t === 'avec échec') out.push('fait échec'); else if (t.startsWith('fourchette')) out.push(foe(t).replace('fourchette sur', 'attaque à la fois')); else if (/^(attaque|cloue)/.test(t)) out.push(foe(t)); }
  if (!me && !out.some(x => /attaque|échec/.test(x))) { const t = threat(fen, m.san); if (t) out.push(t.replace(/^Il /, '').replace(/\.$/, '')); }
  if (!out.length && 'nb'.includes(m.piece) && 'cfbg'.includes(m.from[0]) && m.from[1] === (m.color === 'w' ? '1' : '8')) out.push(`sort ${own(m.piece, me)}`);
  if (!out.length && w.bits.some(t => t.includes('centre'))) out.push('prend de la place au centre');
  if (!out.length) { const r = w.bits.find(t => t.startsWith('occupe')); if (r) out.push(r.replace('occupe', `met ${own('r', me)} sur`)); }
  return out.slice(0, 2).join(' et ');
}
const said = (san: string, c: string) => (c === 'b' ? '…' : '') + san.replace(/[#]$/, '');
/** Un coup raconté en une phrase, ou rien. Les miens : à quoi ils servent. */
export function telling(fen: string, m: Move, me: boolean): string { const d = does(fen, m, me); return d ? `${said(m.san, m.color)} ${d}.` : me ? up(purpose(fen, uciOf(m))) : ''; }
/** Ce qui coince : sa réponse et ce qu'elle fait, puis ce que j'y perds. */
export function troubles(m: Moment): string[] {
  const c = new Chess(m.fen); tryMove(c, m.san); const f = c.fen(), r = m.reply[0] ? tryMove(c, uciToObj(m.reply[0])) : null, d = r ? does(f, r, false) : '', out: string[] = [];
  if (r) out.push(d ? `Il répond ${said(r.san, r.color)} : il ${d}.` : `Il répond ${said(r.san, r.color)}.`);
  const why = dot(m.why); if (why && !why.startsWith('Il répond') && !(/^Il (attaque|menace)/.test(why) && /attaque|menace/.test(d)) && !(/ prend /.test(why) && /prend/.test(d))) out.push(why);
  // sa menace ne se voit parfois qu'au coup d'après : la fourchette, le mat, la pièce prise
  if (!out[1] && r && m.reply[1]) { const y = tryMove(c, uciToObj(m.reply[1])), q = y && c.fen(), z = q && m.reply[2] ? tryMove(c, uciToObj(m.reply[2])) : null, e = z && q ? does(q, z, false) : ''; if (z && /à la fois|mat/.test(e)) out.push(`Puis ${said(z.san, z.color)} ${e}.`); }
  if (!out[1]) { const more = [...reasons(m.fen, m.san, m.reply)].find(([k]) => !k.startsWith('prise')); if (more) out.push(more[1]); }
  if (r && !d && !out[1]) out.push(m.wb >= 55 && m.wa < 55 ? 'Rien ne tombe, mais ton avantage disparaît.' : 'Rien ne tombe tout de suite, mais ses pièces prennent de l\'avance.');
  return out;
}
/** Le conseil : la raison du bon coup. */
export function advice(m: Moment): string[] {
  if (!m.good) return []; const x = tryMove(new Chess(m.fen), uciToObj(m.good.uci)); if (!x) return []; const t = m.good.text, d = does(m.fen, x, true), S = said(x.san, x.color);
  const out = [/^(Tu gagnes|C'est mat|Mat en|Ton pion va)/.test(t) ? (d ? `${S} ${d}. ${dot(t)}` : `${S} : ${t.charAt(0).toLowerCase()}${dot(t.slice(1))}`) : t ? dot(up(t)) : d ? `${S} ${d}.` : `${S} tient la position.`];
  return out;
}
/** La règle à retenir : une question à se poser avant de jouer. Vide si le coup n'en donne pas une vraie. */
export function rule(m: Moment): string {
  if (m.kind === 'found' || !m.good) return ''; const a = new Chess(m.fen), me = a.turn() as Color, he = me === 'w' ? 'b' : 'w', bad = tryMove(new Chess(m.fen), m.san), good = tryMove(new Chess(m.fen), uciToObj(m.good.uci)); if (!bad || !good) return '';
  const M = `${me === 'b' ? '…' : ''}${m.san.replace(/[+#]$/, '')}`, hit = (sq: string) => (a.attackers(sq as never, he) as string[]).length > 0, after = new Chess(m.fen); tryMove(after, m.san); const r = m.reply[0] ? tryMove(after, uciToObj(m.reply[0])) : null;
  const R = r ? said(r.san, r.color) : '';
  if (/mat[e ]/i.test(m.why)) return `Avant ${M}, cherche ses échecs et ses menaces de mat.`;
  if (bad.from === good.from && good.captured && !bad.captured && hit(bad.from)) return 'Ta pièce est attaquée ? Avant de la reculer, regarde ce qu\'elle peut prendre.';
  // ma pièce part, et il prend ce qu'elle gardait
  if (r?.captured && r.to !== bad.to && (a.attackers(r.to as never, me) as string[]).includes(bad.from)) return `Avant de bouger une pièce, regarde ce qu'elle garde. Ici, ${r.to}.`;
  if (good.captured && !bad.captured && /gagnes/.test(m.good.text)) return 'Avant un coup tranquille, regarde toutes tes prises.';
  if (good.san.startsWith('O-O')) return 'Quand le centre s\'ouvre, roque d\'abord.';
  const [k, why] = [...reasons(m.fen, m.san, m.reply)][0] ?? []; if (k && !k.startsWith('prise')) return causeRule(k, M, why!);
  return R ? `Avant ${M}, regarde s'il peut répondre ${R}.` : '';
}
/** La partie en une phrase : ce qui revient, sinon le coup qui a coûté, sinon ce que j'ai trouvé. */
export function story(L: Moment[], w: number): { h: string; sub: string } {
  const miss = L.filter(m => m.kind === 'miss' || (m.kind === 'slip' && m.loss >= 7)), redo = L.filter(m => m.kind === 'miss').length, by = (f: (m: Moment) => string) => { const n = new Map<string, Moment[]>(); for (const m of miss) { const k = f(m); if (k) n.set(k, [...(n.get(k) ?? []), m]); } return [...n.values()].sort((a, b) => b.length - a.length)[0] ?? []; };
  const bad = by(m => gesture(m.san)), good = by(m => (m.good ? gesture(m.good.san) : '')), found = L.filter(m => m.kind === 'found').length, N = ['', 'Un', 'Deux', 'Trois', 'Quatre'][Math.min(4, miss.length)], sub = `Tu finis à ${w} %${redo ? `, en reprenant ${redo} coup${redo > 1 ? 's' : ''}` : ''}.`, d = (m: Moment, s: string) => (m.i % 2 ? '…' : '') + s;
  if (bad.length > 1) return { h: `${['', '', 'Deux', 'Trois', 'Quatre'][Math.min(4, bad.length)]} fois la même erreur : ${d(bad[0], bad[0].san)}`, sub };
  if (good.length > 1 && good[good.length - 1].i - good[0].i <= 6) return { h: `${['', '', 'Deux', 'Trois', 'Quatre'][Math.min(4, good.length)]} fois, il fallait ${d(good[0], good[0].good!.san)}`, sub };
  const slip = L.find(m => m.kind === 'slip'), top = [...miss].sort((a, b) => b.loss - a.loss)[0]; if (miss.length === 1) return { h: `Un seul coup t'a coûté cher : ${at(top.i, top.san)}`, sub }; if (miss.length) return { h: `${N} coups à reprendre, surtout ${at(top.i, top.san)}`, sub };
  return { h: found && !L.some(m => m.kind === 'slip') ? `Rien à reprendre, et ${found > 1 ? `${found} coups difficiles trouvés` : 'un coup difficile trouvé'}` : slip ? `Solide, à un détail près : ${at(slip.i, slip.san)}` : 'Rien à reprendre', sub };
}
/** Un réflexe qui coûte devient un piège : le Némésis me ramène dans la position. `sans` : la partie jusque-là. */
export function learn(m: Moment, sans: string[], side: Color): Trap | null {
  if (m.kind !== 'miss' || !isReflex(m) || !m.good || m.i < 6 || m.i > 30 || m.good.uci === m.uci) return null; const id = trapId(side, m.fen);
  return { id, side, sans: sans.slice(0, m.i), bad: m.san, badU: m.uci, p: +m.me!.toFixed(2), p0: +m.me!.toFixed(2), loss: +m.loss.toFixed(1), top: +m.wb.toFixed(1), pv: [m.uci, ...m.reply.slice(0, 5)], best: m.good.san, bestU: m.good.uci, good: [m.good.uci], seen: 1, did: 1, s: +(m.me! * m.loss * .5).toFixed(2) };
}
export const uciAt = (fen: string, san: string) => { const m = tryMove(new Chess(fen), san); return m ? uciOf(m) : ''; };
