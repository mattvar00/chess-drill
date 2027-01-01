/** Lien avec le serveur : parties analysées chaque nuit et progression partagée entre appareils. */
import type { BranchState, Game, PosState } from '../core/types';
import type { Fault } from '../core/analysis';
import { toGame, type ChessComGame } from '../core/ingest';
import { addFaults, addGames, logEvents, save, store, unsent, woodHistory, type WoodCycle } from './store';
import type { Ev } from '../core/journal';

const TOKEN = 'cd_token', PUSHED = 'cd_pushed', SYNCED = 'cd_synced', CURSOR = 'cd_games_cursor', JCURSOR = 'cd_journal_cursor';
export const getToken = () => localStorage.getItem(TOKEN) || '';
export const lastSync = () => +(localStorage.getItem(SYNCED) || 0);

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try { r = await fetch('/api' + path, { ...init, headers: { ...(getToken() ? { Authorization: 'Bearer ' + getToken() } : {}), 'Content-Type': 'application/json' } }); }
  catch { throw new Error('Serveur injoignable. Vérifie ta connexion.'); }
  if (r.status === 401) throw new Error("Code d'accès refusé.");
  if (!r.ok || !(r.headers.get('Content-Type') || '').includes('json')) throw new Error(`Le serveur a répondu ${r.status}.`);
  return r.json() as Promise<T>;
}

type Remote = Record<string, { value: unknown; updated: number }>;
const woodStamp = () => woodHistory().reduce((m, c) => Math.max(m, c.date), 0);
/** Récupère les nouvelles parties et fautes, puis fusionne la progression : pour chaque ligne ou position, le passage le plus récent gagne. */
export async function sync(): Promise<{ games: number; lines: number }> {
  const user = String(store.state.settings.user || 'matt_chess00');
  // Parties : tout ce qui a changé côté serveur depuis la dernière fois (nouvelles parties, ou anciennes tout juste analysées),
  // page par page. Le curseur n'avance qu'une fois la page enregistrée : une synchro interrompue reprend où elle en était.
  let fresh = 0;
  for (let page = 0; page < 200; page++) {
    const r = await call<{ games: Game[]; cursor: string; more: boolean }>(`/games?user=${encodeURIComponent(user)}&cursor=${encodeURIComponent(localStorage.getItem(CURSOR + ':' + user) || '0:')}`);
    const known = new Map(store.games.map(g => [g.id, g]));
    fresh += r.games.filter(g => !known.has(g.id)).length;
    // les évaluations complètes déjà téléchargées pour une revue sont gardées
    await addGames(r.games.map(g => { const k = known.get(g.id); if (!k) return g;
      // pas encore passée au moteur côté serveur : l'analyse faite sur l'appareil reste ; analysée plus à fond depuis : elle la remplace
      if (!g.st && k.st) return { ...g, st: k.st, cls: k.cls, wp: k.wp, ev: k.ev };
      return k.ev && k.st?.depth === g.st?.depth ? { ev: k.ev, ...g } : g; }));
    // les fautes des parties analysées de cette page (une ancienne partie peut venir d'être analysée)
    const an = r.games.filter(g => g.st);
    if (an.length) await addFaults(await call<Fault[]>(`/faults?user=${encodeURIComponent(user)}&since=${Math.min(...an.map(g => g.t))}&until=${Math.max(...an.map(g => g.t))}`));
    localStorage.setItem(CURSOR + ':' + user, r.cursor);
    if (!r.more) break;
  }

  const remote = await call<Remote>('/progress'); let lines = 0;
  const st = store.state, pushed = +(localStorage.getItem(PUSHED) || 0), out: Remote = {};
  for (const [k, v] of Object.entries(remote)) {
    if (k.startsWith('br:')) { const id = k.slice(3); if (v.updated > (st.br[id]?.last || 0)) { st.br[id] = v.value as BranchState; lines++; } }
    else if (k.startsWith('fault:')) { const id = k.slice(6); if (v.updated > (st.fault[id]?.last || 0)) { st.fault[id] = v.value as PosState; lines++; } }
    else if (k.startsWith('trunk:')) { const id = k.slice(6), t = (st.trunk ??= {}); if (v.updated > (t[id]?.last || 0)) { t[id] = v.value as PosState; lines++; } }
    else if (k === 'wood' && v.updated > woodStamp()) { st.wood = v.value as WoodCycle[]; lines++; }
    else if (k === 'arena') { const have = new Set((st.arena ?? []).map(r => r.t)), add = (v.value as NonNullable<typeof st.arena>).filter(r => !have.has(r.t));
      if (add.length) { st.arena = [...(st.arena ?? []), ...add].sort((a, b) => b.t - a.t).slice(0, 60); lines++; } }
    else if (k === 'bot') { const have = new Set((st.bot ?? []).map(r => r.t)), add = (v.value as NonNullable<typeof st.bot>).filter(r => !have.has(r.t));
      if (add.length) { st.bot = [...(st.bot ?? []), ...add].sort((a, b) => b.t - a.t).slice(0, 120); lines++; } }
    else if (k === 'nem') { for (const [id, t] of Object.entries(v.value as Record<string, number>)) if (!(t >= (st.nem?.[id] ?? Infinity))) { (st.nem ??= {})[id] = t; lines++; } }
    else if (k === 'neuf') { if (JSON.stringify(st.neuf) !== JSON.stringify(v.value)) { st.neuf = v.value as typeof st.neuf; lines++; } }
    else if (k === 'queens') { for (const [id, t] of Object.entries(v.value as Record<string, number>)) if (!st.queens?.[id]) { (st.queens ??= {})[id] = t; lines++; } }
  }
  const mine = (key: string, updated: number, value: unknown) => { if (updated > pushed && updated > (remote[key]?.updated || 0)) out[key] = { value, updated }; };
  for (const [id, s] of Object.entries(st.br)) mine('br:' + id, s.last, s);
  for (const [id, s] of Object.entries(st.fault)) mine('fault:' + id, s.last || 0, s);
  for (const [id, s] of Object.entries(st.trunk ?? {})) mine('trunk:' + id, s.last || 0, s);
  if (woodHistory().length) mine('wood', woodStamp(), woodHistory());
  const aStamp = Math.max(0, ...(st.arena ?? []).map(r => r.t)); if (aStamp) mine('arena', aStamp, st.arena);
  // mes parties contre le Némésis : elles servent aussi à mesurer si mes idées rentrent
  const bStamp = Math.max(0, ...(st.bot ?? []).map(r => r.t)); if (bStamp) {
    // jouées hors ligne pendant que l'autre appareil jouait aussi : il suffit qu'il en manque une au serveur pour tout renvoyer
    const there = new Set(((remote.bot?.value ?? []) as { t: number }[]).map(r => r.t)), updated = Math.max(bStamp, (remote.bot?.updated || 0) + 1);
    if (st.bot!.some(r => !there.has(r.t) && (there.size < 120 || r.t > Math.min(...there)))) { out.bot = { value: st.bot, updated }; if (st.nem) out.nem = { value: st.nem, updated: Math.max(bStamp, (remote.nem?.updated || 0) + 1) }; } }
  const q = st.queens ?? {}, qStamp = Math.max(0, ...Object.values(q)); if (qStamp) mine('queens', qStamp, q);
  if (Object.keys(out).length) await call('/progress', { method: 'PUT', body: JSON.stringify(out) });
  await syncJournal();
  const now = Date.now(); localStorage.setItem(PUSHED, String(now)); localStorage.setItem(SYNCED, String(now));
  if (lines) save();
  return { games: fresh, lines };
}
/**
 * Le journal : on envoie les lignes que le serveur n'a pas, puis on lit celles des autres appareils. Rien n'est jamais écrasé,
 * et une synchro interrompue reprend où elle en était (une ligne envoyée deux fois est ignorée).
 */
export async function syncJournal(): Promise<number> {
  for (let todo = unsent(); todo.length; todo = unsent()) {
    const chunk = todo.slice(0, 400);
    await call('/journal', { method: 'POST', body: JSON.stringify(chunk.map(({ s: _s, ...e }) => e)) });
    await logEvents(chunk.map(e => ({ ...e, s: 1 as const })));
  }
  let got = 0;
  for (let page = 0; page < 100; page++) {
    const r = await call<{ events: Ev[]; cursor: string; more: boolean }>(`/journal?cursor=${encodeURIComponent(localStorage.getItem(JCURSOR) || '0:')}`);
    const have = new Map(store.journal.map(e => [e.id, e])), fresh = r.events.filter(e => !have.get(e.id)?.s);
    got += r.events.filter(e => !have.has(e.id)).length;
    await logEvents(fresh.map(e => ({ ...e, s: 1 as const })));
    localStorage.setItem(JCURSOR, r.cursor);
    if (!r.more) break;
  }
  return got;
}
let pending: ReturnType<typeof setTimeout> | undefined;
/** Synchronisation en arrière-plan après un passage (silencieuse si hors ligne). */
export function syncSoon() { clearTimeout(pending); pending = setTimeout(() => { sync().catch(() => { /* réessayé au prochain passage */ }); }, 4000); }

/** Partie complète avec les évaluations de chaque position (pour la revue), gardée ensuite sur l'appareil. */
export async function fullGame(id: string): Promise<Game | null> {
  const g = store.games.find(x => x.id === id); if (!g) return null; if (g.ev?.length) return g;
  if (!g.st) return g;
  const user = String(store.state.settings.user || 'matt_chess00');
  const full = await call<Game>(`/games/${encodeURIComponent(user)}/${encodeURIComponent(id)}`);
  if (full.ev?.length) { const merged = { ...g, ev: full.ev }; await addGames([merged]); return merged; }
  return g;
}

/**
 * Va chercher tout de suite tes dernières parties sur Chess.com, sans attendre l'analyse de la nuit. Elles arrivent sans l'évaluation
 * du moteur (qui les complétera cette nuit), mais avec la comparaison au répertoire, et les finales se lisent déjà.
 * Renvoie le nombre de nouvelles parties, ou -1 si Chess.com n'a pas répondu.
 */
export async function pullChessCom(): Promise<number> {
  const user = String(store.state.settings.user || 'matt_chess00').trim().toLowerCase(), now = new Date();
  const months = [[now.getUTCFullYear(), now.getUTCMonth() + 1]];
  if (now.getUTCDate() <= 3) { const p = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)); months.unshift([p.getUTCFullYear(), p.getUTCMonth() + 1]); }
  const have = new Set(store.games.map(g => g.id)), fresh: Game[] = [];
  try {
    for (const [y, m] of months) {
      const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user)}/games/${y}/${String(m).padStart(2, '0')}`);
      if (!r.ok) { if (r.status === 404) continue; return -1; }
      const j = await r.json() as { games?: ChessComGame[] };
      for (const cg of j.games ?? []) { const g = toGame(cg, user); if (g && g.sans.length >= 2 && !have.has(g.id)) { have.add(g.id); fresh.push(g); } }
    }
  } catch { return -1; }
  await addGames(fresh);
  return fresh.length;
}
