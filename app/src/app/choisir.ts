/**
 * Contre quoi je joue : une partie à la fois. Le Némésis en a toujours une prête, ciblée, que je peux changer ; ou c'est le hasard ; ou je choisis
 * l'ouverture. Le haut de sa page, et ce que la partie suivante sera (core/tour.ts).
 */
import { Chess, fenKey, tryMove } from '../core/chess';
import { exitPath, suiteId, type Etape } from '../core/etape';
import { pickTraps, type Trap } from '../core/nemesis';
import { exitOf } from '../core/result';
import { program, type Family, type Target } from '../core/torpille';
import { draw, emptyTour, played, queue, type Tour } from '../core/tour';
import type { Color, Game } from '../core/types';
import { esc, icon, plural } from '../ui/dom';
import { allTraps, trapFamily } from './nemesis';
import { etape, etapeTag, familyNameOf, familySystems, openingOfGame, openingThumb } from './openings';
import { BOOK, BR, REP, store } from './store';

/** D'où vient une partie : ciblée, au hasard, choisie dans la liste, ou un de ses pièges touché. */
export type Mode = 'cible' | 'hasard' | 'choix' | 'piege';
/** Une partie : un piège à tendre, une ligne du cours à dérouler, ou le chemin par où je quitte le cours, puis dix coups. */
export interface Item { fam: Family; key: string; mode: Mode; target?: Target; trap?: Trap; suite?: string[] }
/** Une ouverture se propose dès trois rapides ; sous dix, elle est rangée dans « Plus rares » et n'est jamais ciblée sans piège. */
const SOME = 3, KNOWN = 10, /** La file ciblée : de quoi tourner, sans descendre jusqu'aux ouvertures où tout va bien. */ LINE = 8;
const SIDE: Record<Color, string> = { w: 'Blancs', b: 'Noirs' };
export const withSide = (f: Family) => `vec les ${SIDE[f.side]}`;

/* ---------- mes ouvertures ---------- */
/** Mes parties dans chaque ouverture, rangées une fois par jeu de parties. */
let gMemo: { games: Game[]; by: Map<string, Game[]> } | null = null;
function gamesBy(): Map<string, Game[]> {
  if (gMemo?.games === store.games) return gMemo.by; const by = new Map<string, Game[]>();
  for (const g of store.games) { const s = store.state.ignored[g.id] ? null : openingOfGame(g.id), k = s && familySystems(s)[0]?.id; if (k) (by.get(k) ?? by.set(k, []).get(k)!).push(g); }
  for (const l of by.values()) l.sort((a, b) => b.t - a.t); gMemo = { games: store.games, by }; return by;
}
/** Mes ouvertures, avec leurs cours, mes rapides et mes chances après 12 coups. */
export function families(): Family[] {
  return [...gamesBy()].flatMap(([key, all]) => { const G = all.filter(g => g.tc === 'rapid'), b = REP.blocs.find(b => b.systemes.some(s => s.id === key)); if (!G.length || !b || b.id === 'plans') return []; const e = G.map(exitOf).filter((x): x is number => x != null);
    return [{ key, name: familyNameOf(key), sys: familySystems(key).map(s => s.id), side: b.side, games: G.length, exit: e.length >= 3 ? Math.round(e.reduce((a, x) => a + x, 0) / e.length) : null }]; });
}
const recsNow = () => store.state.bot ?? [];

/* ---------- le tour ---------- */
const KEY = 'cd_nem_tour';
function tour(): Tour { try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Tour | null; if (x && x.vu && Array.isArray(x.sac)) return x; } catch { /* un tour neuf */ } return emptyTour(); }
const keep = (t: Tour) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* le tour reprendra au début */ } };
/** La partie est commencée : mon premier coup est joué. */
export const began = (it: Item) => keep(played(tour(), it.key, Date.now(), it.mode === 'hasard' ? mine().map(f => f.key) : undefined));

/** Où porte une partie : dans les coups du cours, ou après. Un piège se range à l'endroit où il attend, sans qu'on dise que c'en est un. */
export const zoneOf = (x: Item): Etape => { if (!x.trap) return x.suite ? 'suite' : 'debut'; const c = new Chess(); for (const s of x.trap.sans) tryMove(c, s); return BOOK[x.trap.side][fenKey(c.fen())]?.user.size ? 'debut' : 'suite'; };
export const idOf = (x: Item) => x.trap?.id ?? (x.suite ? suiteId(x.suite) : x.target!.id), pathOf = (x: Item) => x.trap?.sans ?? x.suite ?? BR[x.target!.id].br.moves.slice(0, x.target!.ply).map(m => m.san);
export const trapsOf = (F: Family[]): { fam: Family; key: string; trap: Trap }[] => allTraps().map(t => { const fam = trapFamily(t, F); return { fam, key: fam.key, trap: t }; });
/**
 * Une partie dans une ouverture, sans viser de piège : là où mes parties prouvent que ça coince ; sinon la suite, puis le début, à tour de rôle.
 * Une partie ciblée « Suite » n'est donc pas toujours un piège.
 */
function inside(fam: Family, mode: Mode): Item | null {
  const recs = recsNow(), P = program([fam], recs, 1)[0], path = exitPath(gamesBy().get(fam.key) ?? [], recs), e = etape(fam.key), late = e ? e === 'suite' : recs.filter(r => r.key === fam.key).length % 2 === 0;
  const a: Item | null = P ? { fam, key: fam.key, mode, target: P.target } : null, b: Item | null = path ? { fam, key: fam.key, mode, suite: path } : null; return (late ? b ?? a : a ?? b);
}
/** Les ouvertures qu'on me joue, les plus fréquentes d'abord. */
const mine = (): Family[] => families().filter(f => f.games >= SOME && inside(f, 'choix')).sort((a, b) => b.games - a.games);

let memo: { games: unknown; bot: unknown; hour: number; out: Item[] } | null = null;
/** La file ciblée : l'ouverture « à revoir », puis ses pièges les plus rentables et celles où je souffre le plus, en alternance. Gardée tant que rien ne change : elle relit les cours. */
function aims(): Item[] {
  const hour = Math.floor(Date.now() / 36e5); if (memo?.games === store.games && memo.bot === store.state.bot && memo.hour === hour) return memo.out;
  const F = families(), recs = recsNow(), T = pickTraps(trapsOf(F).filter(x => x.fam.games >= SOME), recs, LINE), W = program(F, recs, F.length).map(x => x.fam).filter(f => f.games >= KNOWN), L: Item[] = [], add = (x: Item | null | undefined) => { if (x && L.length < LINE && !L.some(y => y.key === x.key)) L.push(x); };
  for (const f of W) if (etape(f.key)) add(inside(f, 'cible')); for (let i = 0; i < LINE; i++) { if (T[i]) add({ ...T[i], mode: 'cible' }); if (W[i]) add(inside(W[i], 'cible')); }
  memo = { games: store.games, bot: store.state.bot, hour, out: L }; return L;
}
/** La partie prête : celle dont c'est le tour. */
export const nextAim = (): Item | null => queue(aims(), tour(), recsNow())[0] ?? null;
/** La partie d'une adresse, ou la suivante dans le même mode. `null` : rien à jouer. */
export function itemOf(mode: Mode, key?: string | null): Item | null {
  if (mode === 'piege') { const x = trapsOf(families()).find(x => x.trap.id === key); return x ? { ...x, mode } : null; }
  if (mode === 'choix') { const f = families().find(f => f.key === key); return f ? inside(f, mode) : null; }
  if (mode === 'hasard') { const f = draw(mine(), x => x.games, tour(), Math.random()); return f ? inside(f, mode) : null; }
  return aims().find(x => x.key === key) ?? nextAim();
}

/* ---------- ce qui s'affiche ---------- */
/** Ce qu'une partie travaille, en mots : « Ciblé, début », « Ciblé, suite », « Au hasard ». Choisie, elle dit seulement où. */
export const aimOf = (x: Item) => { const z = zoneOf(x) === 'debut' ? 'Début' : 'Suite'; return x.mode === 'hasard' ? 'Au hasard' : x.mode === 'choix' ? z : `Ciblé, ${z.toLowerCase()}`; };
const tags = (x: Item) => { const z = zoneOf(x), t = (ic: string, s: string) => `<small class="tg">${icon(ic)}${s}</small>`; return `<span class="tgs">${t('target', 'Ciblé')}${t(z, z === 'debut' ? 'Début' : 'Suite')}</span>`; };
const url = (mode: Mode, back: string, key?: string) => `#/bot?${new URLSearchParams({ m: mode, ...(key ? { k: key } : {}), r: back })}`;
const thumb = (f: Family) => openingThumb(f.key, gamesBy().get(f.key) ?? [], f.side);
/** Ce qui m'attend, sur la carte de l'onglet Entraînement : l'ouverture prête. */
export const botToday = (): string => nextAim()?.fam.name ?? '';

let side: Color = 'w';
const row = (f: Family, back: string) => `<a class="op-row" href="${url('choix', back, f.key)}">${thumb(f)}<span class="op-t"><b>${esc(f.name)}</b>${etapeTag(f.key) || `<small>${plural(f.games, 'partie')}</small>`}</span>${icon('chev', 'chev')}</a>`;
/** Le haut de la page du Némésis : la partie prête, le hasard, et la liste. Toucher lance ; seul « Changer » reste sur la page. */
export function mountPick(host: HTMLElement, back: string): void {
  const all = mine();
  const draws = () => {
    const x = nextAim(), L = all.filter(f => f.side === side).sort((a, b) => +!!etape(b.key) - +!!etape(a.key)), main = L.filter(f => f.games >= KNOWN), rare = L.filter(f => f.games < KNOWN);
    host.innerHTML = `${x ? `<section class="surf nx"><div class="nx-h">${thumb(x.fam)}<div><b>${esc(x.fam.name)}</b><small>A${withSide(x.fam)}</small>${tags(x)}</div></div><div class="nx-b"><button type="button" class="btn" id="nxO">${icon('refresh')}Changer</button><a class="btn pri" href="${url('cible', back, x.key)}">Jouer</a></div></section>` : ''}
      ${all.length ? `<a class="surf nx-l" href="${url('hasard', back)}"><span class="nx-i">${icon('shuffle')}</span><span class="body"><b>Au hasard</b><small>Une de tes ${all.length} ouvertures, sans te dire laquelle</small></span>${icon('chev', 'chev')}</a>
      <h2 class="op-h">Choisir une ouverture</h2><div class="seg rp-side" role="group" aria-label="Camp">${(['w', 'b'] as const).map(s => `<button type="button" data-side="${s}" aria-pressed="${s === side}">Avec les ${SIDE[s]}</button>`).join('')}</div>
      ${main.length ? `<div class="surf rp-card">${main.map(f => row(f, back)).join('')}</div>` : ''}${rare.length ? `<details class="rp-rare"><summary><span>Plus rares</span><small>${plural(rare.length, 'ouverture')}</small>${icon('chev', 'chev')}</summary><div class="surf rp-card">${rare.map(f => row(f, back)).join('')}</div></details>` : ''}` : ''}`;
    host.querySelectorAll<HTMLButtonElement>('[data-side]').forEach(b => b.addEventListener('click', () => { side = b.dataset.side as Color; draws(); }));
    host.querySelector('#nxO')?.addEventListener('click', () => { keep(played(tour(), x!.key, Date.now())); draws(); host.querySelector<HTMLElement>('#nxO')?.focus({ preventScroll: true }); });
  };
  draws();
}
