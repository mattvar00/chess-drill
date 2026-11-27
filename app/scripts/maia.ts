/**
 * Passe Maia, après l'analyse de nuit : pour chaque partie déjà analysée par Stockfish et pas encore vue par Maia,
 * calcule à quel point chaque coup joué est probable à cinq niveaux (1100 à 2700), et l'envoie à l'API.
 * C'est la matière du profil « face à tes adversaires » (src/core/skill.ts).
 *
 *   npx tsx scripts/maia.ts --user matt_chess00 --days 400 --max 400
 *   npx tsx scripts/maia.ts --input parties.json --out maia.json      (hors ligne : un tableau de parties au format Game)
 *
 * Variables d'environnement : API_URL + API_TOKEN. Le modèle (maia3-5m) vient du paquet maia3-js ; il tourne sur le processeur.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { Maia3 } from 'maia3-js';
import { replay } from '../src/core/analysis';
import { uciOf } from '../src/core/chess';
import { MAIA_ELOS, packP } from '../src/core/skill';
import type { Game } from '../src/core/types';

const { values: a } = parseArgs({ options: { user: { type: 'string', multiple: true }, days: { type: 'string', default: '400' }, max: { type: 'string', default: '400' }, input: { type: 'string' }, out: { type: 'string' }, redo: { type: 'boolean', default: false } } });
const users = a.user ?? (process.env.USERS || 'matt_chess00').split(',').filter(Boolean);
const API = process.env.API_URL?.replace(/\/$/, ''), TOKEN = process.env.API_TOKEN, SINCE = Math.floor(Date.now() / 1000) - +a.days! * 86400;
const UA = 'chess-drill/2.0 (Maia ; github.com/mattvar00/chess-drill)';
async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(API + path, { ...init, headers: { 'User-Agent': UA, Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json', ...init?.headers } });
  if (!r.ok) throw new Error(`${path} → HTTP ${r.status}`); return r.json() as Promise<T>;
}

/** `mp` d'une partie : cinq valeurs par demi-coup (une par niveau), dans l'ordre des coups. */
export async function maiaPass(maia: Maia3, g: Pick<Game, 'sans'>): Promise<number[]> {
  const { fens, moves } = replay(g.sans), ucis = moves.map(uciOf), mp = new Array<number>(moves.length * MAIA_ELOS.length).fill(99);
  for (const [k, elo] of MAIA_ELOS.entries()) {
    const out = await maia.predictBatch(moves.map((_, i) => ({ fen: fens[i], priorMoves: ucis.slice(0, i), selfElo: elo, oppoElo: elo })), { maxBatchSize: 64, topK: 0 });
    out.forEach((r, i) => { mp[i * MAIA_ELOS.length + k] = packP(r.moves.get(ucis[i]) ?? 0); });
  }
  return mp;
}

async function main() {
  const maia = new Maia3({ variant: '5m' }); await maia.load();
  const todo: { user: string; game: Game }[] = [];
  if (a.input) for (const game of JSON.parse(await readFile(a.input, 'utf8')) as Game[]) todo.push({ user: users[0], game });
  else { if (!API) throw new Error('API_URL requis (ou --input)');
    for (const user of users) { const all = await call<Game[]>(`/api/games?user=${encodeURIComponent(user)}&since=${SINCE}`);
      const need = all.filter(g => g.st && g.sans?.length && (a.redo || !g.mp)); console.log(`${user} : ${all.length} partie(s), ${need.length} sans Maia`);
      for (const game of need) todo.push({ user, game }); } }
  const list = todo.sort((x, y) => y.game.t - x.game.t).slice(0, +a.max!), done: { user: string; id: string; mp: number[] }[] = []; let pending: typeof done = []; const t0 = Date.now();
  const flush = async (all = false) => { if (!API || a.input || !pending.length || (!all && pending.length < 20)) return; const batch = pending; pending = []; await call('/api/maia', { method: 'POST', body: JSON.stringify({ results: batch }) }); };
  for (const { user, game } of list) {
    const t = Date.now();
    try { const r = { user, id: game.id, mp: await maiaPass(maia, game) }; done.push(r); pending.push(r); await flush(); console.log(`✓ ${game.id} ${game.sans.length} demi-coups · ${((Date.now() - t) / 1000).toFixed(1)} s`); }
    catch (e) { console.error(`✗ ${game.id} : ${(e as Error).message}`); }
  }
  await flush(true);
  console.log(`Maia : ${done.length}/${list.length} en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (a.out) await writeFile(a.out, JSON.stringify(done));
  if (list.length && !done.length) process.exit(1);
}
if (process.argv[1]?.endsWith('maia.ts')) main().catch(e => { console.error(e); process.exit(1); });
