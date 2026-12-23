/**
 * « À lui de jouer » : les gaffes punies par un coup calme (ni échec, ni prise). C'est la seule faute que Matthieu fait plus souvent que
 * ses adversaires (+36 % en décembre 2026, +37 % en novembre, à danger égal). L'exercice part de la position juste après son coup :
 * il cherche le coup de l'adversaire. Logique pure.
 */
import { Chess, tryMove, type Move } from './chess';
import { hanging, type Fault } from './analysis';
import { balance } from './puzzle';
import { matPhrase } from './review';
import { priorityFaults, type PosStates } from './wood';
import type { Color } from './types';

/** Points de chances entre le coup calme et le coup suivant : en dessous, il y a plusieurs réponses et la question n'est pas nette. */
export const CLEAR = 12;
/** Une séance. */
export const SET = 5;
/** Là, le tort est d'avoir manqué son propre coup, pas d'avoir laissé jouer l'adversaire. */
export const MISSED = new Set(['Capture gagnante ratée', 'Tactique ratée', 'Échec gagnant raté', 'Pièce à prendre', 'Mat raté', 'Mauvaise reprise']);
/** Dans `state.fault`, à part de « retrouver le bon coup » : ce n'est pas la même question. */
export const calmKey = (id: string) => 'calme:' + id;

const sans = (line: string) => line.split(/\s+/).map(t => t.replace(/^\d+\.+/, '')).filter(Boolean);
/** Le coup calme qui punit la faute, ou null. Un échec joué juste avant ne laisse que des parades : ce n'est pas une menace à voir. */
export function quietReply(f: Pick<Fault, 'theme' | 'played'>): string | null {
  const r = sans(f.played.refut)[0]; return r && !/[+#x=]/.test(r) && !/[+#]/.test(f.played.san) && !MISSED.has(f.theme) ? r : null;
}
export const calmFaults = (faults: Fault[]) => faults.filter(isCalm);
const states = (faults: Fault[], st: PosStates): PosStates => Object.fromEntries(faults.map(f => [f.id, st[calmKey(f.id)]]));
/** La prochaine séance : ce qui est à revoir, puis le plus coûteux et le plus récent. Une position réussie ne revient pas avant sa date. */
export function calmSet(faults: Fault[], st: PosStates, n = SET, now = Date.now()): Fault[] {
  // dire la menace demande de rejouer la position : on ne le fait que pour les premières de la file, l'accueil n'attend pas
  const all = faults.filter(clear), s = states(all, st), take = (l: Fault[]) => { const out: Fault[] = []; for (const f of priorityFaults(l, s, l.length, now)) { if (out.length === n) break; if (isCalm(f)) out.push(f); } return out; };
  const open = take(all.filter(f => !s[f.id]?.due || s[f.id]!.due! <= now)); return open.length ? open : take(all);
}
/** Combien n'ont encore jamais été vues. */
export const calmLeft = (faults: Fault[], st: PosStates) => calmFaults(faults).filter(f => !st[calmKey(f.id)]?.reps).length;

/** La position juste après ta faute, et ton coup. */
export function afterFault(f: Pick<Fault, 'fen' | 'played'>): { fen: string; move: Move } | null { const c = new Chess(f.fen), m = tryMove(c, f.played.san); return m ? { fen: c.fen(), move: m } : null; }

const NAME: Record<string, string> = { q: 'ta dame', r: 'ta tour', b: 'ton fou', n: 'ton cavalier', p: 'ton pion' }, MANY: Record<string, string> = { r: 'tes deux tours', b: 'tes deux fous', n: 'tes deux cavaliers', p: 'tes pions' }, WORTH = 'qrbnp';
/** Ce que menace le coup calme, en mots : un mat au coup suivant, ou les pièces qu'il vient d'attaquer. Vide si la menace n'est pas aussi directe. */
export function threat(fen: string, san: string): string {
  const c = new Chess(fen), by = c.turn(), you: Color = by === 'w' ? 'b' : 'w', m = tryMove(c, san); if (!m) return ''; const now = c.fen(), p = now.split(' ');
  // l'adversaire rejouerait-il, qu'est-ce qui tombe ? (la prise en passant n'a plus de sens)
  p[1] = by; p[3] = '-'; let mate: Move | undefined; try { mate = new Chess(p.join(' ')).moves({ verbose: true }).find(x => x.san.includes('#')); } catch { /* position impossible à passer */ }
  if (mate) return `Il menace mat en ${mate.to}.`;
  const hit: string[] = []; for (const row of c.board()) for (const x of row) if (x && x.color === you && x.type !== 'k' && hanging(now, x.square, you) && !hanging(fen, x.square, you)) hit.push(x.type);
  if (!hit.length) return ''; const words = [...WORTH].filter(t => hit.includes(t)).map(t => (hit.filter(h => h === t).length > 1 && MANY[t]) || NAME[t]);
  return `Il attaque ${words.length > 1 ? `${words.slice(0, -1).join(', ')} et ${words[words.length - 1]}` : words[0]}.`;
}
const said = new WeakMap<Fault, string>();
/** Pourquoi le coup calme gagne : la menace, sinon le matériel perdu au bout de la suite. Vide : rien qu'on puisse montrer. */
export function calmWhy(f: Fault): string {
  const memo = said.get(f); if (memo != null) return memo; let out = ''; const a = afterFault(f), r = quietReply(f);
  if (a && r) { out = threat(a.fen, r);
    if (!out) { const e = new Chess(a.fen); for (const x of sans(f.played.refut).slice(0, 6)) if (!tryMove(e, x)) break; const lost = balance(a.fen, f.side) - balance(e.fen(), f.side); if (lost >= 2) out = `Au bout de la suite, tu perds ${matPhrase(lost)}.`; } }
  said.set(f, out); return out;
}
/** Une faute devient un exercice quand la réponse est calme, nettement la meilleure, et qu'on peut dire ce qu'elle menace. Les fautes d'avant la mesure (`gap` absent) passent. */
const clear = (f: Fault) => (f.gap == null || f.gap >= CLEAR) && !!quietReply(f);
export const isCalm = (f: Fault) => clear(f) && !!calmWhy(f);
