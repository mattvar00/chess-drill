/**
 * Maia-3 : un réseau qui prédit le coup qu'un humain d'un classement donné jouerait (et non le meilleur coup).
 * Sur 369 parties de Matthieu il devine 59 % des coups des adversaires, contre 45 % pour Stockfish : c'est lui qui joue
 * l'adversaire dans Arena quand la base Lichess n'a plus de parties. Il tourne dans un Web Worker, chargé à la demande (22 Mo, une fois).
 */
import { MAIA_MODEL } from './maia-files';

export interface MaiaMove { uci: string; p: number }
const BASE = new URL((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || './', location.href).href;
let w: Worker | null = null, seq = 0, ready: Promise<void> | null = null, mine: { url: string; p: Promise<void> } | null = null;
const wait = new Map<number, { res: (v: { ok?: boolean; moves?: [string, number][] }) => void; rej: (e: Error) => void }>();

function ask(msg: Record<string, unknown>): Promise<{ ok?: boolean; moves?: [string, number][] }> {
  if (!w) {
    w = new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = e => { const d = e.data as { id: number; error?: string; ok?: boolean; moves?: [string, number][] }, p = wait.get(d.id); if (!p) return; wait.delete(d.id); if (d.error) p.rej(new Error(d.error)); else p.res(d); };
    w.onerror = e => { e.preventDefault(); for (const p of wait.values()) p.rej(new Error('Maia : ' + (e.message || 'erreur'))); wait.clear(); w = null; ready = null; mine = null; };
  }
  const id = ++seq; return new Promise((res, rej) => { wait.set(id, { res, rej }); w!.postMessage({ id, ...msg }); });
}
/** Charge Maia (une seule fois). À appeler en avance : le premier chargement télécharge le modèle. */
export function maiaLoad(): Promise<void> {
  return ready ??= ask({ type: 'load', model: BASE + MAIA_MODEL }).then(() => { /* prêt */ }, e => { ready = null; throw e; });
}
/**
 * Les coups qu'un joueur classé `elo` jouerait ici, du plus au moins probable. `prior` : tous les coups de la partie (uci) depuis le début.
 * Rend null si Maia n'est pas prêt dans le délai (l'appelant se rabat sur le moteur).
 */
export async function maiaMoves(fen: string, prior: string[], elo: number, timeoutMs = 6000): Promise<MaiaMove[] | null> {
  const late = new Promise<null>(r => setTimeout(() => r(null), timeoutMs));
  try {
    const out = await Promise.race([maiaLoad().then(() => ask({ type: 'predict', fen, prior, elo })), late]);
    return out?.moves ? out.moves.map(([uci, p]) => ({ uci, p })) : null;
  } catch { return null; }
}
/** Charge ma copie : le modèle de base et ses écarts (`delta`). Une seule fois ; un échec se retente au prochain appel. */
export function moiLoad(delta: string): Promise<void> {
  if (mine?.url === delta) return mine.p; const p = ask({ type: 'moi', model: BASE + MAIA_MODEL, delta: new URL(delta, BASE).href }).then(() => { /* prêt */ }, e => { mine = null; throw e; }); mine = { url: delta, p }; return p;
}
/** Les coups que JE jouerais ici. Ma copie a appris avec 150 points de plus que mon Elo Chess.com (l'échelle de Lichess) : on lui parle pareil. */
export async function moiMoves(delta: string, fen: string, prior: string[], elo: number, timeoutMs = 6000): Promise<MaiaMove[] | null> {
  const late = new Promise<null>(r => setTimeout(() => r(null), timeoutMs));
  try { const out = await Promise.race([moiLoad(delta).then(() => ask({ type: 'predict', who: 'moi', fen, prior, elo: elo + 150 })), late]); return out?.moves ? out.moves.map(([uci, p]) => ({ uci, p })) : null; } catch { return null; }
}
/** Tire un coup : le plus probable (`sure`), ou au sort selon les probabilités parmi les coups qu'un humain joue vraiment (au moins `floor`). */
export function pickMaia(moves: MaiaMove[], sure: boolean, floor = 0.04, rnd = Math.random): MaiaMove | null {
  if (!moves.length) return null; if (sure) return moves[0];
  const pool = moves.filter(m => m.p >= floor); if (!pool.length) return moves[0];
  let x = rnd() * pool.reduce((s, m) => s + m.p, 0);
  for (const m of pool) { x -= m.p; if (x <= 0) return m; }
  return pool[pool.length - 1];
}
