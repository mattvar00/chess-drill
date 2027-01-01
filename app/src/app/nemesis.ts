/**
 * Ce que mon Némésis sait de moi : ses données (le modèle de ma façon de jouer et ses pièges), et leur page. Le lot livré avec l'app sert de
 * départ ; chaque semaine, le dépôt en publie un nouveau (.github/workflows/nemesis.yml), que l'app prend toute seule.
 */
import first from '../data/nemesis.json';
import { analyseGame } from '../core/book';
import { Chess, tryMove } from '../core/chess';
import { nearBranch } from '../core/drill';
import { bilan, IDEES } from '../core/idees';
import { often, plyLabel, statusOf, type Nemesis, type Trap } from '../core/nemesis';
import type { Family } from '../core/torpille';
import type { Game } from '../core/types';
import { miniBoard, pieceSrc } from '../ui/board';
import { nemesis } from '../ui/coach';
import { esc, icon, plural } from '../ui/dom';
import { rich } from '../ui/notation';
import { familyNameOf, familySystems } from './openings';
import { BOOK, BR, store } from './store';

const KEY = 'cd_nemesis'; let now: Nemesis | null = null;
const ok = (x: unknown): x is Nemesis => !!x && typeof (x as Nemesis).v === 'string' && typeof (x as Nemesis).model === 'string' && Array.isArray((x as Nemesis).traps);
export function knows(): Nemesis { if (now) return now; const base = first as unknown as Nemesis; try { const x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (ok(x) && x.v > base.v) return now = x; } catch { /* celui de l'app */ } return now = base; }
/** Ses pièges : ceux de la semaine, et les réflexes vus dans nos parties depuis. */
export function allTraps(): Trap[] { const T = knows().traps, ids = new Set(T.map(t => t.id)); return [...T, ...(store.state.bot ?? []).flatMap(r => r.learnt ?? []).filter(t => !ids.has(t.id) && ids.add(t.id)).slice(0, 30)]; }
/** A-t-il appris quelque chose depuis ? Une fois par ouverture de l'app ; sans réseau, on garde ce qu'on a. */
export async function refreshNemesis(): Promise<void> { const r = await fetch('/api/nemesis/nemesis.json').catch(() => null); if (!r?.ok) return; const x = await r.json().catch(() => null); if (ok(x) && x.v > knows().v) { now = x; try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { /* repris la prochaine fois */ } } }

const fams = new Map<string, string | null>();
/** L'ouverture d'un piège : celle de mes cours qu'il suit le plus longtemps. */
export function trapFamily(t: Trap, F: Family[]): Family {
  let k = fams.get(t.id); if (k === undefined) { const id = nearBranch({ a: analyseGame(BOOK, BR, t.sans, t.side) } as Game, BR); k = id ? familySystems(BR[id].sys.id)[0]?.id ?? null : null; fams.set(t.id, k); }
  return F.find(f => f.key === k) ?? { key: k ?? `?${t.side}`, name: k ? familyNameOf(k) : 'Autre ouverture', sys: [], side: t.side, games: 0, exit: null };
}

const scene = (t: Trap) => { const c = new Chess(); for (const s of t.sans) tryMove(c, s); return miniBoard(c, t.side); };
export function viewNemesis(root: HTMLElement, back: string, card = '', hide = new Set<string>()): void {
  const N = knows(), recs = store.state.bot ?? [], T = allTraps(), by = (s: string[]) => T.filter(t => s.includes(statusOf(t.id, recs))), all = by(['open', 'fell', 'dodged']), soon = (t: Trap) => hide.has(trapFamily(t, []).key), open = [...all.filter(t => !soon(t)), ...all.filter(soon)], solved = by(['solved']), gone = N.fixed ?? [], /** Ceux des ouvertures du moment restent pliés : sinon la liste dirait où il m'attend. */ TOP = Math.min(8, all.filter(t => !soon(t)).length);
  const row = (t: Trap, done = false) => { const s = statusOf(t.id, recs), note = done && t.p0 && t.p < t.p0 ? `${often(t.p0)} avant` : esc(trapFamily(t, []).name);
    return `<a class="rowi" href="#/bot?${new URLSearchParams({ x: t.id, r: back })}">${scene(t)}<span class="body"><b>${rich(plyLabel(t.sans.length, t.bad))}</b><small>${note}</small>${done || s === 'open' ? '' : `<small class="${s === 'fell' ? 'bad' : 'ok'}">${s === 'fell' ? 'Tombé la dernière fois' : 'Évité une fois'}</small>`}</span><em>−${Math.round(t.loss)} %<small>${t.p < .1 ? 'presque plus' : often(t.p)}</small></em></a>`; };
  const list = (L: Trap[], done = false) => `<div class="surf card list nem-t">${L.map(t => row(t, done)).join('')}</div>`, fixed = [...solved, ...gone.filter(g => !solved.some(s => s.id === g.id))];
  // ce qu'il cherche dans toutes mes parties, quelle que soit l'ouverture ; un plan n'y entre qu'une fois croisé
  const ideas = IDEES.map(x => ({ x, b: bilan(x.id, recs) })).filter(({ x, b }) => !x.plan || b.n).map(({ x, b }) => `<div class="rowi"><img src="${pieceSrc(x.piece)}" alt="" width="40" height="40"><span class="body"><b>${esc(x.nom)}</b><small>${esc(x.regle)}</small></span>${b.n ? `<em>${b.ok} sur ${b.n}<small>évité</small></em>` : ''}</div>`).join('');
  root.innerHTML = `<section class="nem"><div class="nem-h">${nemesis('smirk')}<p>J'ai appris à jouer comme toi sur ${N.games.toLocaleString('fr-FR')} parties. Je sais où tu vas te tromper.</p></div>${card}
    <h2 class="op-h">À vérifier avant de jouer</h2><div class="surf card list nem-t nem-i">${ideas}</div>
    ${open.length ? `<h2 class="op-h">Ses pièges</h2>${TOP ? list(open.slice(0, TOP)) : ''}${open.length > TOP ? `<details class="rp-rare"><summary><span>Les suivants</span><small>${plural(open.length - TOP, 'piège')}</small>${icon('chev', 'chev')}</summary>${list(open.slice(TOP))}</details>` : ''}` : ''}
    ${fixed.length ? `<h2 class="op-h">Pièges évités</h2>${list(fixed, true)}` : ''}</section>`;
}
