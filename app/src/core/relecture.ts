/**
 * Relire une partie contre mon Némésis comme une leçon : ce qui coince, le conseil, la règle à retenir, et pourquoi j'ai joué ça. « Prévu » ne sert
 * que s'il change quelque chose : un coup que ma copie joue souvent est un réflexe, il reviendra dans mes parties, donc le Némésis le rejoue ;
 * un coup rare est un accident, on passe. Des règles, aucun modèle de langue : tout se lit sur l'échiquier ou dans la suite du moteur. Logique pure.
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from './chess';
import { ideeOf, reflexOf } from './idees';
import type { Trap } from './nemesis';
import { threat } from './calm';
import { gesture, purpose, reasons } from './neuf';
import { balance } from './puzzle';
import { haul } from './reason';
import { whatMove } from './review';
import type { Color } from './types';

/** Un coup qui a compté. `reply` : la suite du moteur après mon coup ; `line` : après le bon ; `me`, `level` : la part de fois où ma copie, et les joueurs de mon niveau, le jouent. */
export interface Moment {
  i: number; kind: 'miss' | 'slip' | 'found'; fen: string; prev: Move | null; san: string; uci: string; good: { uci: string; san: string; text: string } | null;
  wb: number; wa: number; loss: number; find: number | null; why: string; reply: string[]; line: string[]; me: number | null; level: number | null;
  /** Ce qu'il menaçait si je n'avais rien fait ; le coup tentant qui perdait, et sa punition. */
  menace?: string | null; lure?: { uci: string; san: string; p: number; wa: number; reply: string[] } | null;
  /** L'explication essayée au moteur, phrase par phrase (core/verifie.ts). Elle passe avant celle des règles. */
  proof?: { ko: string[]; ok: string[]; tried?: { san: string }[] } | null;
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
export const own = (t: string, me: boolean) => `${'rq'.includes(t) ? (me ? 'ta' : 'sa') : me ? 'ton' : 'son'} ${NOM[t]}`;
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
  return out.slice(0, 2).join(' et ').replace(/^fait échec et (attaque à la fois ton roi)/, '$1');
}
export const said = (san: string, c: string) => (c === 'b' ? '…' : '') + san.replace(/[#]$/, '');
/** Un coup raconté en une phrase, ou rien. Les miens : à quoi ils servent. */
export function telling(fen: string, m: Move, me: boolean): string { const d = does(fen, m, me); return d ? `${said(m.san, m.color)} ${d}.` : me ? up(purpose(fen, uciOf(m))) : ''; }
/** Un coup de la démonstration : ce qu'il fait, et les cases qu'il attaque. */
export interface Step { san: string; m: Move; me: boolean; text: string; hit: string[] }
/**
 * La punition jusqu'au coup où elle se comprend, pas un de moins : un sacrifice sans l'échec qui le rembourse n'explique rien. `key` : ce coup-là, le mat,
 * la pièce gagnée pour de bon, ou l'attaque double que je ne peux pas prendre. -1 si la suite du moteur ne montre rien de net. `end` : ce qui reste. `calm` : la position une fois les prises finies.
 */
export function punish(fen: string, san: string, reply: string[]): { steps: Step[]; key: number; end: string; calm?: string } {
  const a = new Chess(fen), me = a.turn() as Color, he: Color = me === 'w' ? 'b' : 'w', b0 = balance(fen, he); if (!tryMove(a, san)) return { steps: [], key: -1, end: '' };
  const F = [a.fen()], S: Move[] = [], king = (m?: Move) => m?.piece === 'k' && !m.san.startsWith('O'); for (const u of reply.slice(0, 10)) { const m = tryMove(a, uciToObj(u)); if (!m) break; S.push(m); F.push(a.fen()); }
  const back = (k: number) => (S[k + 1] ? !!S[k + 1].captured && S[k + 1].to === S[k].to : (new Chess(F[k + 1]).moves({ verbose: true }) as Move[]).some(x => x.to === S[k].to)), bal = (k: number) => balance(F[Math.min(k, S.length - 1) + 1], he) - b0;
  const hits = (k: number) => { const c = new Chess(F[k + 1]), o = new Chess(F[k]); return c.board().flat().filter(p => p && p.color === me && 'nbrq'.includes(p.type) && (c.attackers(p.square, he) as string[]).includes(S[k].to) && !(o.attackers(p.square, he) as string[]).includes(S[k].from)).map(p => p!.square as string); };
  let key = -1; for (let k = 0; k < S.length && key < 0; k += 2) { const d = does(F[k], S[k], false); if (S[k].san.includes('#') || (!back(k) && (/à la fois/.test(d) || (S[k].san.includes('+') && hits(k).length)))) key = k; else if (S[k].captured && !back(k) && Math.min(bal(k), bal(k + 1), bal(k + 3)) >= 1) key = k; }
  if (!S.length) return { steps: [], key, end: '' };
  const H = key < 0 ? [] : hits(key), c = new Chess(F[key + 1]), x = S[key + 1], y = S[key + 2], mate = key >= 0 && S[key].san.includes('#'), nm = (sq: string) => own(c.get(sq as never)!.type, true) + ' ' + sq;
  // on va jusqu'à la prise quand elle suit ; sinon jusqu'à ma parade, si c'est mon roi qui doit s'en charger
  const taken = !mate && y?.captured && H.includes(y.to), guard = !taken && king(x) ? H.find(q => (new Chess(F[key + 2]).attackers(q as never, me) as string[]).includes(x.to)) : undefined, last = key < 0 ? Math.min(3, S.length - 1) : mate ? key : taken ? key + 2 : guard ? key + 1 : key;
  const steps = S.slice(0, last + 1).map((m, k): Step => { const mine = k % 2 === 1, p = S[k - 1], d = !mine && k !== key && back(k) ? (m.captured ? `prend ${own(m.captured, true)} ${m.to}${m.san.includes('+') ? ' et fait échec' : ''}` : m.san.includes('+') ? 'fait échec' : '') : does(F[k], m, mine), n = said(m.san, m.color), re = mine && m.captured && m.to === p.to;
    return { san: m.san, m, me: mine, hit: mine ? [] : [...(m.san.includes('+') ? [new Chess(F[k + 1]).findPiece({ type: 'k', color: me } as never)[0] as string] : []), ...(k === key ? hits(k) : [])], text: re ? (m.piece === 'k' ? 'Ton roi reprend.' : `Tu reprends avec ${own(m.piece, true)}.`) : mine && king(m) ? `Ton roi va en ${m.to}${guard && k === key + 1 ? ` pour garder ${nm(guard)}` : ''}.` : d ? `${up(mine ? 'tu' : 'il')} ${mine ? `joues ${n}` : d}.` : mine ? `Tu joues ${n}.` : `Il joue ${n}.` }; });
  // la question qu'on se pose : pourquoi ne pas prendre ? parce que la pièce qui pourrait est clouée
  const K = key < 0 ? null : new Chess(F[key + 1]), q = K && S[key], stuck = q && !mate ? (K!.attackers(q.to as never, me) as string[]).find(s => K!.get(s as never)!.type !== 'k' && !(K!.moves({ verbose: true }) as Move[]).some(x => x.from === s && x.to === q.to)) : undefined;
  if (q && stuck) { const kg = K!.findPiece({ type: 'k', color: me } as never)[0], had = new Set(K!.attackers(kg, he) as string[]), o = K!.get(stuck as never)!, G = new Chess(F[key + 1]); G.remove(stuck as never); const by = (G.attackers(kg, he) as string[]).find(s => !had.has(s));
    if (by) steps[key].text += ` ${up(own(o.type, true))} ne peut pas ${'qr'.includes(q.piece) ? 'la' : 'le'} prendre : ${own(G.get(by as never)!.type, false)} ${by} ${'qr'.includes(o.type) ? 'la' : 'le'} cloue.`; }
  // et si mon roi allait ailleurs ? on essaie toutes mes réponses, et on compte ce que chacune perd
  let other = ''; if (guard && K) { const L = (K.moves({ verbose: true }) as Move[]).filter(x => !(x.from === S[key + 1].from && x.to === S[key + 1].to)), W = L.map(x => { const g = new Chess(F[key + 1]); g.move(x.san); const t = (g.moves({ verbose: true }) as Move[]).find(y => y.from === S[key].to && y.to === guard && !!y.captured); if (!t) return ''; g.move(t.san); return (g.attackers(guard as never, me) as string[]).length ? '' : haul(fen, g.fen(), he); });
    if (L.length && W.every(x => x && x === W[0])) other = `Partout ailleurs, il prend ton ${NOM[c.get(guard as never)!.type]}, et tu as perdu ${W[0]}.`; }
  // le bilan se lit quand les prises sont finies, pas au milieu d'un échange
  let q1 = last + 1; while (S[q1]?.captured) q1++;
  const lost = haul(fen, F[q1], he), B = new Chess(F[last + 1]), sq = B.findPiece({ type: 'k', color: me } as never)[0] as string, queen = B.findPiece({ type: 'q', color: he } as never).length > 0, out = steps.some(x => x.me && king(x.m)) && (me === 'w' ? /[KQ]/ : /[kq]/).test(fen.split(' ')[2]);
  return { steps, key, calm: F[q1], end: key < 0 ? '' : [mate ? 'C\'est mat.' : taken || S[key]?.captured ? (lost ? `Tu perds ${lost}.` : '') : other, out && !mate && queen ? `Ton roi n'avait pas roqué : ${'cdef'.includes(sq[0]) ? 'il finit à découvert, au centre' : 'il ne le pourra plus'}.` : ''].filter(Boolean).join(' ') };
}
/** Ce qui coince : sa réponse et ce qu'elle fait, puis ce que j'y perds. */
export function troubles(m: Moment): string[] {
  const c = new Chess(m.fen); tryMove(c, m.san); const f = c.fen(), r = m.reply[0] ? tryMove(c, uciToObj(m.reply[0])) : null, d = r ? does(f, r, false) : '', out: string[] = [];
  // il prend, et je peux reprendre : son attaque ne compte pas, c'est la suite qui dit pourquoi
  const z = r && m.reply[1] && m.reply[1].slice(2, 4) === r.to ? punish(m.fen, m.san, m.reply) : null;
  if (r && z && z.key > 0) { const n = (x: Step) => said(x.san, x.m.color), D = (k: number) => z.steps[k].text.replace(/^Il /, '').replace(/ T(on|a) [^.]* cloue\.$/, '');
    out.push(`Il répond ${n(z.steps[0])}${r.captured ? ` : il prend ${own(r.captured, true)} ${r.to}` : ''}.`);
    // l'idée d'abord : le coup qui fait mal. Le chemin pour y arriver se regarde sur l'échiquier
    out.push(z.key === 2 ? `Si tu reprends, ${n(z.steps[2])} ${D(2)}` : `${['', '', 'Deux', 'Trois', 'Quatre', 'Cinq'][z.key / 2]} coups plus loin, ${n(z.steps[z.key])} ${D(z.key)}`);
    if (z.end.replace(/^Partout ailleurs[^.]*\. ?/, '')) out.push(z.end.replace(/^Partout ailleurs[^.]*\. ?/, '').replace(/ : il [^.]*\./, '.')); return out; }
  // je reprends sa pièce au coup suivant : ce qu'elle attaquait ne compte pas
  const gone = !!r && !!m.reply[1] && m.reply[1].slice(2, 4) === r.to, D = !gone ? d : r!.captured ? `prend ${own(r!.captured, true)} ${r!.to}, et tu reprends` : '';
  if (r) out.push(D ? `Il répond ${said(r.san, r.color)} : il ${D}.` : `Il répond ${said(r.san, r.color)}.`);
  const why = /avantage disparaît/.test(m.why) ? '' : dot(m.why); if (why && !why.startsWith('Il répond') && !(/^Il (attaque|menace)/.test(why) && /attaque|menace/.test(d)) && !(/ prend /.test(why) && /prend/.test(d))) out.push(why);
  // sa menace ne se voit parfois qu'au coup d'après : la fourchette, le mat, la pièce prise
  if (!out[1] && r && m.reply[1]) { const y = tryMove(c, uciToObj(m.reply[1])), q = y && c.fen(), z = q && m.reply[2] ? tryMove(c, uciToObj(m.reply[2])) : null, e = z && q ? does(q, z, false) : ''; if (z && /à la fois|mat/.test(e)) out.push(`Puis ${said(z.san, z.color)} ${e}.`); }
  if (!out[1]) { const more = [...reasons(m.fen, m.san, m.reply)].find(([k]) => !k.startsWith('prise')); if (more) out.push(more[1]); }
  // le tort n'est pas toujours ce qu'il répond : souvent, c'est ce que je laisse passer
  const missed = /^(Tu gagnes|C'est mat|Mat en|Ton pion va)/i.test(m.good?.text ?? '') && !out.some(x => /tu perds|mat\b|mate|à la fois|va à dame/i.test(x));
  if (missed) { const t = m.good!.text.replace(/\.$/, ''), w = /^Tu gagnes (.*)/i.exec(t)?.[1]; return [`Tu avais mieux : ${w ? `gagner ${w}` : /^Ton pion/i.test(t) ? 'amener ton pion à dame' : /^C'est/i.test(t) ? 'un mat tout de suite' : `un ${t.charAt(0).toLowerCase()}${t.slice(1)}`}.`]; }
  if (r && !out[1] && (/et tu reprends$/.test(D) || !/mat|à la fois|dame|prend/.test(D))) out.push(`Rien ne se perd tout de suite, mais ta position baisse : ${Math.round(m.wb)} % avant, ${Math.round(m.wa)} % après.`);
  return out;
}
/** La même position, à lui de jouer : ce qu'il ferait si je passais. Vide en échec. */
export function passed(fen: string): string { const c = new Chess(fen); if (c.isCheck()) return ''; const p = fen.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; try { return new Chess(p.join(' ')).fen(); } catch { return ''; } }
/** « Il menaçait …Nxf2, qui attaque à la fois ta dame et ta tour. », puis comment mon coup y répond. Vide sans menace. */
export function parried(m: Moment): string[] {
  const f = m.menace ? passed(m.fen) : '', t = f ? tryMove(new Chess(f), uciToObj(m.menace!)) : null, c = new Chess(m.fen), x = m.good && tryMove(c, uciToObj(m.good.uci)); if (!t || !x) return []; const d = does(f, t, false), a = new Chess(m.fen), S = said(x.san, x.color), on = (g: Chess) => g.attackers(t.to as never, x.color) as string[];
  const how = x.to === t.from ? `${S} prend ${own(t.piece, false)} avant` : x.from === t.to ? `${S} met ${own(x.piece, true)} à l'abri` : on(c).includes(x.to) && !on(a).includes(x.from) ? `${S} garde ${t.to}` : on(c).length > on(a).length ? `${S} fait garder ${t.to}` : !tryMove(new Chess(c.fen()), uciToObj(m.menace!)) ? `${S} l'en empêche` : '';
  return [`Il menaçait ${said(t.san, t.color)}${d ? ` : il ${d}` : ''}.`, ...(how ? [how + '.'] : [])];
}
/** Le conseil : la raison du bon coup. */
export function advice(m: Moment): string[] {
  if (!m.good) return []; const x = tryMove(new Chess(m.fen), uciToObj(m.good.uci)); if (!x) return []; const t = m.good.text, d = does(m.fen, x, true), S = said(x.san, x.color);
  const out = [/^(Tu gagnes|C'est mat|Mat en|Ton pion va)/.test(t) ? (d ? `${S} ${d}. ${dot(t)}` : `${S} : ${t.charAt(0).toLowerCase()}${dot(t.slice(1))}`) : t ? dot(up(t)) : d ? `${S} ${d}.` : ''], p = m.kind === 'found' || !out[0] ? parried(m) : [];
  // un coup trouvé se comprend par ce qu'il évite : la menace d'abord ; sa parade remplace une raison vague
  if (p.length && t && m.menace && t.includes(sanLine(passed(m.fen), [m.menace], 1)[0]?.replace(/[+#]$/, '') || '\0')) return out;
  if (p.length) return out[0] && (p.length < 2 || /prend|attaque|échec|mat|cloue|gagne/.test(out[0]) || t) ? [p[0], out[0]] : p;
  return out[0] ? out : m.kind === 'found' ? [] : [`${S} tient la position.`];
}
/** La règle à retenir : une question qui sert dans une autre partie, jamais le coup d'ici. Lue dans la vraie cause (`ko`) ; vide si l'erreur n'en donne pas une. */
export function rule(m: Moment, ko: string[] = m.proof?.ko ?? [m.why]): string {
  if (m.kind === 'found' || !m.good) return ''; const a = new Chess(m.fen), me = a.turn() as Color, he = me === 'w' ? 'b' : 'w', bad = tryMove(new Chess(m.fen), m.san), good = tryMove(new Chess(m.fen), uciToObj(m.good.uci)); if (!bad || !good) return '';
  const T = ko.filter(t => !/^Ça commence au /.test(t)).join(' '), V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 }, by = (c: Chess, sq: string, s: Color) => c.attackers(sq as never, s) as string[], after = new Chess(m.fen); tryMove(after, m.san); const r = m.reply[0] ? tryMove(new Chess(after.fen()), uciToObj(m.reply[0])) : null;
  if (/te mate|c'est mat|fait mat/i.test(T)) return r?.san.match(/[+#]/) ? 'Avant de jouer, cherche tous ses échecs.' : 'Avant ton plan, regarde si ton roi est en danger.';
  if (bad.piece !== 'p' && bad.from === good.from && good.captured && !bad.captured && by(a, bad.from, he).length) return 'Ta pièce est attaquée ? Avant de la reculer, regarde ce qu\'elle peut prendre.';
  if (good.captured && !bad.captured && !/tu perds/i.test(T) && /gagn/i.test(`${T} ${m.good.text}`)) return 'Avant un coup tranquille, regarde toutes tes prises.';
  // une de mes idées : toujours la même phrase, pour qu'elle reste
  const id = m.reply[0] && !/^Tu avais mieux/.test(T) ? reflexOf(m.fen, m.uci, m.reply[0]) : null; if (id) return ideeOf(id)!.regle;
  if (/finale de pions/.test(T) && (bad.captured || (r?.captured && r.to === bad.to))) return 'Avant le dernier échange, demande-toi qui gagne la finale de pions.';
  if (/ne garde plus/.test(T)) return ideeOf('garde')!.regle;
  if (/menaçait déjà/.test(T) || (r && /^Il menaçait/.test(m.proof?.ok[0] ?? '') && m.proof!.ok[0].includes(r.san.replace(/[+#]$/, '')))) return 'Avant ton plan, demande-toi ce qu\'il menace.';
  // sans raison prouvée, il n'y a rien à retenir
  if (!r || (/^Ta position baisse/m.test(ko[ko.length - 1] ?? ''))) return ''; if (/^Tu avais mieux/.test(T)) return /[+#]/.test(good.san) ? 'Avant de te décider, cherche tous tes échecs.' : /attaque/.test(m.good.text) ? 'Avant de te décider, cherche ce que tu peux attaquer.' : '';
  // un échange égal n'est pas la faute : ce qui suit l'est, et la règle parlerait d'autre chose
  if (r.captured && r.to === bad.to) return (bad.captured ? V[bad.captured] >= V[bad.piece] : V[r.piece] >= V[bad.piece] && by(after, bad.to, me).length > 0) ? '' : bad.captured ? 'Avant de prendre, compte qui reprend, jusqu\'au bout.' : bad.piece === 'p' ? 'Avant d\'avancer un pion, regarde qui peut le prendre.' : 'Avant de poser une pièce, regarde qui peut la prendre.';
  if (r.captured && V[r.piece] >= V[r.captured] && by(a, r.to, he).length && /Si tu reprends|Tu reprends avec|Reprendre ne suffit/.test(T)) return 'Une pièce est défendue ? Vérifie que tu peux vraiment reprendre.';
  const g = new Chess(m.fen); tryMove(g, good.san); const same = g.moves({ verbose: true }).some(x => x.from === r.from && x.to === r.to) && by(g, r.to, me).length <= by(a, r.to, me).length;
  if (r.captured && !a.isCheck() && !same && by(a, r.to, he).includes(r.from)) return 'Avant ton plan, regarde ce qu\'il peut déjà prendre.';
  if (/à la fois/.test(T)) return 'Avant de jouer, cherche chez lui le coup qui attaque deux pièces.';
  const b = new Chess(after.fen()); tryMove(b, r.san); if (/tu perds/i.test(T) && !r.captured && !'kp'.includes(bad.piece) && by(b, bad.to, he).includes(r.to) && good.to !== bad.to && !by(after, bad.to, he).includes(r.from)) return 'Avant de poser une pièce, cherche d\'où il peut l\'attaquer.';
  if (r.san.includes('+')) return 'Avant de jouer, cherche tous ses échecs.';
  if (r.piece === 'p' && /attaque/.test(T)) return 'Ses pions aussi attaquent : regarde où ils peuvent avancer.';
  return '';
}
/**
 * Ses réponses au bon coup, trois au plus et toutes différentes : ce que jouent les gens de mon niveau (au moins une fois sur douze), dans l'ordre,
 * et toujours la meilleure du moteur, pour que je ne m'entraîne pas que contre des fautes.
 */
export function replies(human: { uci: string; p: number }[] | null, good: string[], best: string | null): string[] {
  const H = [...(human ?? [])].filter(h => h.p >= .08).sort((a, b) => b.p - a.p).map(h => h.uci), top = best ?? good[0], out = [...new Set([...H.slice(0, 3), ...(H.length ? [] : good.slice(0, 2))])]; if (top && !out.includes(top)) { if (out.length === 3) out[2] = top; else out.push(top); }
  return out.length < 2 ? [...new Set([...out, ...good])].slice(0, 2) : out;
}
/** La partie en une phrase : ce qui revient, sinon le coup qui a coûté, sinon ce que j'ai trouvé. */
export function story(L: Moment[], w: number, high = w): { h: string; sub: string } {
  // les erreurs reprises ne comptent plus dans la partie. Si aucun coup gardé n'explique la moitié de la baisse, l'histoire est la glissade (`high` : mes chances au plus haut)
  const fall = high - w, worst = Math.max(0, ...L.filter(m => m.kind === 'slip').map(m => m.loss)); if (fall >= 10 && worst < fall / 2) return { h: `${L.some(m => m.kind === 'miss') ? 'Erreurs reprises' : 'Pas de grosse erreur'}, mais tu as glissé de ${Math.round(high)} à ${Math.round(w)} %`, sub: '' };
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
