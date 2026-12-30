/**
 * Chaque nuit, après l'analyse : cherche les erreurs d'ouverture qui reviennent et dont aucune leçon ne parle, et en écrit la leçon
 * (core/neuf.ts : des règles, pas de modèle de langue ; un modèle peut ensuite redire les phrases, sans rien y ajouter : scripts/redire.ts). Le résultat part dans la progression, sous la clé « neuf » ; l'app le lit à la synchro.
 *
 *   API_URL=… API_TOKEN=… npx tsx scripts/nouvelles.ts --user matt_chess00
 *   npx tsx scripts/nouvelles.ts --input scripts/qa/.donnees.json --out neuf.json [--tout]     (hors ligne ; --tout : sans écarter les leçons déjà écrites)
 */
import { readFile, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { parseArgs } from 'node:util';
import { Chess, tryMove, uciOf } from '../src/core/chess';
import { indexBranches, analyseGame, buildBook } from '../src/core/book';
import { refBranch } from '../src/core/drill';
import { keyOfSys, type Lesson } from '../src/core/lecons';
import { gesture, lessonFrom, newKey, repeated, type Hit, type Lines } from '../src/core/neuf';
import { myWpOf, verdict, type Rule } from '../src/core/suivi';
import type { Game, Repertoire } from '../src/core/types';
import { winPct } from '../src/core/winpct';
import rep from '../src/data/repertoire.json';
import suivi from '../src/data/suivi.json';
import { planLesson, slideOf, type Turn } from '../src/core/plan';
import { retell } from './redire';
import { UciEngine } from './uci';

const { values: a } = parseArgs({ options: { user: { type: 'string', default: 'matt_chess00' }, input: { type: 'string' }, out: { type: 'string' }, depth: { type: 'string', default: '16' }, tout: { type: 'boolean', default: false } } });
const API = process.env.API_URL?.replace(/\/$/, ''), auth = { Authorization: `Bearer ${process.env.API_TOKEN}`, 'Content-Type': 'application/json' };
const R = rep as unknown as Repertoire, BR = indexBranches(R), BOOK = buildBook(R), W = suivi as unknown as Record<string, { r: Rule[] }[]>;

async function main() {
  let games: Game[];
  if (a.input) games = (JSON.parse(await readFile(a.input, 'utf8')) as { games: Game[] }).games;
  else { if (!API) throw new Error('API_URL requis'); const r = await fetch(`${API}/api/games?user=${encodeURIComponent(a.user!)}&since=${Math.floor(Date.now() / 1000) - 120 * 86400}`, { headers: auth }); if (!r.ok) throw new Error(`parties : HTTP ${r.status}`); games = await r.json() as Game[]; }
  games = games.filter(g => g.tc === 'rapid' && g.sans?.length).map(g => ({ ...g, a: analyseGame(BOOK, BR, g.sans, g.color) } as Game));
  const keys = new Map(games.map(g => { const id = refBranch(g, BR); return [g.id, keyOfSys(id ? BR[id].sys.id : null, g.color)]; })), keyOf = (g: Game) => keys.get(g.id)!;
  // ce dont une leçon parle déjà : le coup que sa règle montre du doigt, à un coup près
  const told = new Map<string, number[]>(), toldIn = (g: Game) => { let l = told.get(g.id); if (!l) told.set(g.id, l = [keyOf(g), ...(g.color === 'w' ? ['Ton pion f|0'] : [])].flatMap(k => (W[k] ?? []).flatMap(x => { const v = verdict(x.r, g.sans, g.color === 'w', myWpOf(g)); return v?.v === 'ko' ? [v.ply] : []; }))); return l; };
  const found = repeated(games, keyOf, (g, i) => !a.tout && toldIn(g).some(p => Math.abs(p - i) <= 2), Math.max(...games.map(g => g.t))).filter(f => a.tout || !(W[f.key] ?? []).some(x => x.r.some(r => r.bad?.split(' ').map(gesture).includes(f.move))));
  /** Le bon coup d'une leçon déjà écrite n'est pas une nouvelle idée. */
  const taught = (key: string, better: string) => !a.tout && (W[key] ?? []).some(x => x.r.some(r => r.good?.split(' ').map(gesture).includes(better)));
  const jobs = found.flatMap(f => f.hits), L = new Map<Hit, Lines>(); let next = 0; const D = +a.depth!;
  await Promise.all(Array.from({ length: Math.max(1, cpus().length) }, async () => {
    // un moteur neuf par position : sa mémoire d'une position à l'autre changeait les leçons d'une nuit à la suivante
    for (let k = next++; k < jobs.length; k = next++) { const E = new UciEngine({ threads: 1, hashMb: 64 }), h = jobs[k], c = new Chess(); for (const s of h.g.sans.slice(0, h.i)) tryMove(c, s); const me = h.g.color, w = (x: { cp: number | null; mate: number | null }) => { const p = winPct(x.cp, x.mate); return me === 'w' ? p : 100 - p; };
      const b = await E.eval(c.fen(), D, 4), ls = (b.lines ?? []).filter(l => l.pv.length), p = tryMove(c, h.g.sans[h.i])!, r = c.isGameOver() ? null : await E.eval(c.fen(), D, 1), top = Math.max(...ls.map(w));
      L.set(h, { best: b.pv, good: ls.filter(l => top - w(l) <= 2 && l.pv[0] !== uciOf(p)).map(l => l.pv[0]), reply: r?.pv ?? [] }); E.quit(); } }));
  const out: Record<string, Lesson> = {}; let kept = 0;
  for (const f of found) { const l = lessonFrom(f, h => L.get(h) ?? null, taught); console.log(`${l ? '✓' : ' '} ${f.key} ${f.move} : ${f.hits.length} sur ${f.n}${l ? ` · ${l.i[0].h}` : ''}`); if (l && kept < 6) { out[newKey(f)] = l; kept++; } }
  console.log(`${found.length} geste(s) qui coûtent, ${kept} avec une raison`);
  // le plan oublié : mes dernières parties où tout file sans gaffe, et le coup que je repoussais ; les deux plus nets
  const recent = Math.max(...games.map(g => g.t)) - 45 * 86400, S = games.filter(g => g.t >= recent).flatMap(g => slideOf(g) ?? []).sort((x, y) => y.g.t - x.g.t).slice(0, 16), P = S.map(s => s.at.map((): Turn | null => null)); next = 0; const todo = S.flatMap((s, i) => s.at.map((ply, k) => ({ s, i, ply, k })));
  await Promise.all(Array.from({ length: Math.max(1, cpus().length) }, async () => { for (let q = next++; q < todo.length; q = next++) { const { s, i, ply, k } = todo[q], E = new UciEngine({ threads: 1, hashMb: 64 }), c = new Chess(); for (const x of s.g.sans.slice(0, ply)) tryMove(c, x);
    const b = await E.eval(c.fen(), D, 4), w = (x: { cp: number | null; mate: number | null }) => { const p = winPct(x.cp, x.mate); return s.g.color === 'w' ? p : 100 - p; }, ls = (b.lines ?? []).filter(l => l.pv.length), top = Math.max(...ls.map(w)); P[i][k] = { best: b.pv, good: ls.filter(l => top - w(l) <= 2).map(l => l.pv[0]) }; E.quit(); } }));
  const plans = S.flatMap((s, i) => planLesson(s, P[i]) ?? []).sort((x, y) => y.n - x.n); for (const p of plans) console.log(`${plans.indexOf(p) < 2 ? '✓' : ' '} ${p.key} : ${p.n} fois · ${p.lesson.i[0].w}`); for (const p of plans.slice(0, 2)) out[p.key] = p.lesson;
  console.log(`${S.length} parties qui filent sans gaffe, ${plans.length} avec un plan oublié`);
  // une leçon garde sa date de naissance d'une nuit à l'autre : seules les parties jouées après peuvent la battre
  const was: Record<string, Lesson> = a.input ? {} : await fetch(`${API}/api/progress`, { headers: auth }).then(r => (r.ok ? r.json() : {})).then(p => (p as { neuf?: { value?: Record<string, Lesson> } }).neuf?.value ?? {}, () => ({})), now = Math.max(...games.map(g => g.t));
  for (const [k, l] of Object.entries(out)) { l.born = was[k]?.born ?? now; l.since = Math.max(l.since ?? 0, l.born); }
  if (a.out) await writeFile(a.out, JSON.stringify(out, null, 1));
  if (!a.input) { const said = await retell(out, was), r = await fetch(`${API}/api/progress`, { method: 'PUT', headers: auth, body: JSON.stringify({ neuf: { value: said, updated: Date.now() } }) }); if (!r.ok) throw new Error(`envoi : HTTP ${r.status}`); }
}
main().then(() => process.exit(0), e => { console.error(e); process.exit(1); });
