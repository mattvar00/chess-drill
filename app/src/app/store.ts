/** État de l'app en mémoire, chargé depuis IndexedDB. */
import rep from '../data/repertoire.json';
import type { Game, Repertoire, BranchState } from '../core/types';
import { analyseGame, buildBook, indexBranches } from '../core/book';
import { devCounts } from '../core/drill';
import { addDay } from '../core/streak';
import type { Fault } from '../core/analysis';
import { emptyState, getAllGames, getAllGFaults, getFlag, getJournal, getState, migrateLegacy, putGFaults, putGames, putJournal, putState, setFlag, type AppState } from '../storage/db';
import { foldCards, seedFromBranch, seedFromFault, type Card, type Ev } from '../core/journal';
import { meetings, type Meet } from '../core/played';

export const REP = rep as unknown as Repertoire;
export const BR = indexBranches(REP);
/** Le livre du répertoire actuel : chaque partie y est recomparée au chargement, pour que ses sorties suivent les lignes ajoutées depuis son analyse. */
export const BOOK = buildBook(REP);
const rematch = (g: Game): Game => { try { return { ...g, a: analyseGame(BOOK, BR, g.sans, g.color) }; } catch { return g; } };

/** Nombre de variantes « Le milieu de jeu » d'un cours : le plan joué au-delà de l'ouverture. */
export const planLines = (sysId: string) => REP.blocs.flatMap(b => b.systemes).find(x => x.id === sysId)?.branches.filter(b => b.plan).length ?? 0;

/** Cycle Woodpecker en cours (repris après une fermeture de l'app) et cycles terminés. */
export interface WoodCur { ids: string[]; i: number; solved: number; elapsed: number; label: string; back?: string; plan?: boolean; tried?: number }
export interface WoodCycle { date: number; time: number; solved: number; n: number; label: string }
export const store = { state: emptyState() as AppState, games: [] as Game[], faults: [] as Fault[], devs: {} as Record<string, number>, journal: [] as Ev[] };
export const woodHistory = () => ((store.state.wood ?? []) as WoodCycle[]).filter(c => c && typeof c.date === 'number' && typeof c.time === 'number');
export const woodCur = () => (store.state.woodCur ?? null) as WoodCur | null;

export async function loadStore() {
  await migrateLegacy(); store.state = await getState(); store.games = (await getAllGames()).map(rematch); refreshDevs();
  store.faults = sortFaults(Object.values(await getAllGFaults()).flat() as Fault[]);
  store.journal = await getJournal(); await seedJournal();
}

/* ---------- Journal et cartes (voir core/journal.ts) ---------- */
let cardMemo: Map<string, Card> | null = null;
/** Les cartes de révision, recalculées à partir du journal quand il change. */
export const cards = () => (cardMemo ??= foldCards(store.journal));
/** Ajoute des lignes au journal (ou remplace celles de même identifiant, reçues du serveur). */
export async function logEvents(evs: Ev[]) {
  if (!evs.length) return; const byId = new Map(store.journal.map(e => [e.id, e])); for (const e of evs) byId.set(e.id, e);
  store.journal = [...byId.values()]; cardMemo = null; await putJournal(evs);
}
/** Les lignes pas encore envoyées au serveur. */
export const unsent = () => store.journal.filter(e => !e.s);
/**
 * Une seule fois : l'ancienne progression (par variante et par faute) est reprise dans le journal, pour que les cartes
 * ne repartent pas de zéro. L'ancienne progression n'est pas touchée, et une copie est gardée.
 */
async function seedJournal() {
  if (await getFlag('journal:seeded')) return;
  const evs: Ev[] = [], faults = new Map(store.faults.map(f => [f.id, f]));
  for (const [id, s] of Object.entries(store.state.br)) { const r = BR[id]; if (r) evs.push(...seedFromBranch(id, r.br.moves, r.bloc.side, s)); }
  for (const [id, s] of Object.entries(store.state.fault)) { const f = faults.get(id); if (f) evs.push(...seedFromFault(id, f.fen, f.best.uci, s)); }
  await setFlag('state:avant-journal', JSON.parse(JSON.stringify(store.state)));
  await logEvents(evs); await setFlag('journal:seeded', { at: Date.now(), n: evs.length });
}
let playedMemo: Map<string, Meet[]> | null = null;
/** Les positions du cours rencontrées dans tes parties (voir core/played.ts), recalculées quand la liste des parties change. */
export const played = () => (playedMemo ??= meetings(store.games));
export function refreshDevs() { store.devs = devCounts(store.games, store.state.fixed, BR); playedMemo = null; }
/** État d'une ligne pour le tirage : la progression, plus les déviations vues en partie. */
export function weightStates(): Record<string, BranchState | undefined> {
  const out: Record<string, BranchState | undefined> = { ...store.state.br };
  for (const id in store.devs) { const s = out[id]; out[id] = { clean: 0, runs: 0, last: 0, due: 0, ivl: 0, ease: 2.3, fails: 0, ...s, devs: store.devs[id] }; }
  return out;
}
let timer: ReturnType<typeof setTimeout> | undefined;
export function save() { clearTimeout(timer); timer = setTimeout(() => { void putState(store.state); }, 150); }
export async function addGames(games: Game[]) {
  if (!games.length) return; await putGames(games);
  const byId = new Map(store.games.map(g => [g.id, g])); for (const g of games) byId.set(g.id, rematch(g));
  store.games = [...byId.values()]; refreshDevs();
}
const isFault = (f: Fault) => !!f && typeof f.id === 'string' && !!f.fen && !!f.best?.uci && !!f.played;
const sortFaults = (l: Fault[]) => l.filter(isFault).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
/** Enregistre les fautes reçues du serveur, rangées par partie. */
export async function addFaults(faults: Fault[]) {
  if (!faults.length) return; const byGame: Record<string, Fault[]> = {};
  for (const f of faults) if (isFault(f)) (byGame[f.game] ??= []).push(f);
  await putGFaults(byGame);
  const keep = store.faults.filter(f => !byGame[f.game]); store.faults = sortFaults([...keep, ...Object.values(byGame).flat()]);
}
/** Jours où tu t'es entraîné (pour la série). */
export const trainingDays = () => (Array.isArray(store.state.settings.days) ? store.state.settings.days : []) as string[];
export function markActive() { store.state.settings.days = addDay(trainingDays()); save(); }

/** Plan du jour : étapes faites aujourd'hui (« tac », « lines », « review »). Il repart de zéro chaque matin. */
const today = () => new Date().toLocaleDateString('sv');
export const planDone = (): string[] => { const p = store.state.settings.plan as { day: string; done: string[] } | undefined; return p?.day === today() && Array.isArray(p.done) ? p.done : []; };
/** Bilan de la dernière leçon finie, pour l'écran qui suit. */
export let lastLesson: { bloc: string; sys: string; rank: number; doneBefore: number; clean: number; lines: number; best: number; ms: number } | null = null;
export function markPlan(step: string) { const d = planDone(); if (!d.includes(step)) { store.state.settings.plan = { day: today(), done: [...d, step] }; save(); } }
