/**
 * Stockage local : IndexedDB (plus de plafond à 5 Mo).
 *  - store « games » : une entrée par partie (avec ses évaluations)
 *  - store « gfaults » : les positions d'exercice extraites d'une partie
 *  - store « kv » : la progression (lignes, positions, réglages…)
 *  - store « journal » : une ligne par coup à trouver (voir core/journal.ts)
 * Au premier lancement, les données de l'ancienne version (localStorage « drill_matt_v3 ») sont importées.
 */
import type { Game, BranchState, PosState } from '../core/types';
import type { Ev } from '../core/journal';

export interface AppState {
  br: Record<string, BranchState>; fault: Record<string, PosState>; ignored: Record<string, boolean>;
  pref: Record<string, string>; fixed: Record<string, boolean>; settings: Record<string, unknown>;
  wood?: unknown[]; woodCur?: unknown; maia?: unknown; planDone?: Record<string, unknown>;
  /** Le tronc : l'état de chaque position, par identifiant de fiche. */
  trunk?: Record<string, PosState>;
  /** Dames gagnées : ouverture → date de la promotion. Une dame gagnée reste gagnée, même si des lignes s'ajoutent. */
  queens?: Record<string, number>;
  /** Les leçons écrites la nuit sur tes erreurs qui reviennent (scripts/nouvelles.ts). */
  neuf?: Record<string, import('../core/lecons').Lesson>;
  /** Les ouvertures travaillées contre le Némésis : la date de la première fois (core/preuve.ts). */
  nem?: Record<string, number>;
  /** Parties Arena : les plus récentes d'abord (voir app/arena.ts). */
  /** Mes parties contre le bot, la dernière d'abord (core/torpille.ts). */
  bot?: import('../core/torpille').BotRec[];
  arena?: { t: number; sys: string; mode: 'r' | 'p'; w: number; verdict: string; dev: number | null; errs: number; moves: string[]; g?: string }[];
}
export const emptyState = (): AppState => ({ br: {}, fault: {}, ignored: {}, pref: {}, fixed: {}, settings: { user: 'matt_chess00', depth: 12, movetime: 350 } });
const DB_NAME = 'chess-drill', VERSION = 2, LEGACY_KEY = 'drill_matt_v3';

let dbp: Promise<IDBDatabase> | null = null;
export function openDB(factory: IDBFactory = indexedDB): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = factory.open(DB_NAME, VERSION);
    r.onupgradeneeded = () => { const db = r.result;
      if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' }).createIndex('t', 't');
      if (!db.objectStoreNames.contains('gfaults')) db.createObjectStore('gfaults');
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('journal')) db.createObjectStore('journal', { keyPath: 'id' }); };
    // une autre fenêtre de l'app ouverte sur une version plus récente : on lui laisse la place au lieu de la bloquer
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; res(r.result); }; r.onerror = () => rej(r.error);
  });
  return dbp;
}
export function _resetForTests() { dbp = null; }
const done = (t: IDBTransaction) => new Promise<void>((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
const req = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export async function getAllGames(): Promise<Game[]> { const db = await openDB(); return req(db.transaction('games').objectStore('games').getAll()) as Promise<Game[]>; }
export async function putGames(games: Game[]): Promise<void> { if (!games.length) return; const db = await openDB(); const t = db.transaction('games', 'readwrite'); const s = t.objectStore('games'); for (const g of games) s.put(stripCache(g)); return done(t); }
export async function getAllGFaults(): Promise<Record<string, unknown[]>> { const db = await openDB(); const t = db.transaction('gfaults'); const s = t.objectStore('gfaults');
  const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]); const out: Record<string, unknown[]> = {}; keys.forEach((k, i) => { out[String(k)] = vals[i] as unknown[]; }); return out; }
export async function putGFaults(map: Record<string, unknown[]>): Promise<void> { const db = await openDB(); const t = db.transaction('gfaults', 'readwrite'); for (const k in map) t.objectStore('gfaults').put(map[k], k); return done(t); }
export async function getState(): Promise<AppState> { const db = await openDB(); const v = await req(db.transaction('kv').objectStore('kv').get('state')); return { ...emptyState(), ...(v as AppState | undefined) }; }
export async function putState(s: AppState): Promise<void> { const db = await openDB(); const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(s, 'state'); return done(t); }
export async function getJournal(): Promise<Ev[]> { const db = await openDB(); return req(db.transaction('journal').objectStore('journal').getAll()) as Promise<Ev[]>; }
export async function putJournal(evs: Ev[]): Promise<void> { if (!evs.length) return; const db = await openDB(); const t = db.transaction('journal', 'readwrite'); const s = t.objectStore('journal'); for (const e of evs) s.put(e); return done(t); }
export async function getFlag(k: string): Promise<unknown> { const db = await openDB(); return req(db.transaction('kv').objectStore('kv').get(k)); }
export async function setFlag(k: string, v: unknown) { const db = await openDB(); const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); return done(t); }

/** Les champs préfixés par « _ » sont des caches calculés : on ne les écrit pas. */
function stripCache<T extends object>(o: T): T { const c: Record<string, unknown> = {}; for (const [k, v] of Object.entries(o)) if (!k.startsWith('_')) c[k] = v; return c as T; }

/** Import unique des données de l'ancienne version. Renvoie le nombre de parties importées. */
export async function migrateLegacy(ls: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): Promise<number> {
  if (await getFlag('migrated')) return 0; let n = 0;
  const raw = ls ? ls.getItem(LEGACY_KEY) : null;
  if (raw) { const L = JSON.parse(raw) as AppState & { games?: Record<string, Game>; gfaults?: Record<string, unknown[]> };
    const games = Object.values(L.games || {}); await putGames(games); n = games.length;
    await putGFaults(L.gfaults || {});
    const { games: _g, gfaults: _f, ...rest } = L; await putState({ ...emptyState(), ...rest }); }
  await setFlag('migrated', { at: Date.now(), from: raw ? LEGACY_KEY : null, games: n }); return n;
}
