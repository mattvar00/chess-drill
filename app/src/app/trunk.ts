/**
 * Les ouvertures à l'écran. Un modèle simple, celui de Chessreps :
 * une ouverture = une liste de lignes ; un chiffre = lignes apprises sur le total ;
 * deux gestes = « Apprendre » (la ligne suivante) et « Réviser » (les lignes à revoir).
 * Une ligne se joue toujours en entier, depuis le coup 1.
 */
import { Chess, tryMove, uciOf, uciToObj, type Move } from '../core/chess';
import { cardById, ideaAt, cardStatus, courseLines, filOf, linesToReview, openingLines, pathTo, playable, reviewCard, shouldReschedule, stateById, statusOfLine, trunkOf, trunkOk, valuesOf, variantsOf, type LineStatus, type OpeningLine, type TrunkCard, type Variant, type Via, evalAt, gainOf, slipBetween, slipOfEvals, type LineValue, type Slip, type SlipKind } from '../core/trunk';
import type { PosState, System } from '../core/types';
import { Board, miniFen } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { coachUnderBoard, coachSay, tight, type Mood } from '../ui/coach';
import { rich } from '../ui/notation';
import { evalBar, pawns, setEval } from '../ui/evalbar';
import { nudge, swapIn } from '../ui/motion';
import { suiteUrl } from './arena';
import { lineTitle, plainName } from '../core/names';
import { outcome, suitesOf, tell, type Suite } from '../core/suite';
import { reflexOf, trapText } from '../core/reflex';
import { SFX } from '../ui/sound';
import { BR, REP, markActive, played, save, store } from './store';
import { slipOf, withGames, type Meet } from '../core/played';
import { essaysOf, whatIfs, type WhatIf } from '../core/whatif';
import { syncSoon } from './api';
import { learnedAt, proofOf, type Proof } from '../core/result';
import { explorerSlot } from './explorer';
import { go, redirect } from './nav';

/** Ce que tu as fait dans l'app sur une position, puis son état une fois tes parties comptées : c'est celui-ci que tout l'onglet lit. */
const own = (id: string): PosState | undefined => stateById(id, store.state.trunk, store.state.br);
const st = (id: string): PosState | undefined => withGames(own(id), played().get(id));
/** « 3.Bc4 » ou « 3…e6 » : le coup joué au demi-coup `ply` (compté depuis zéro). */
const numbered = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 === 0 ? '.' : '…'}${san}`;
const getLS = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const setLS = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* stockage bloqué */ } };
/** Les écarts déjà posés (« Et s'il joue autre chose ? »), avec leur date : on pose d'abord les autres. */
const ASKED = 'cd_ecarts';
const asked = (): Record<string, number> => { try { return JSON.parse(getLS(ASKED) || '{}') as Record<string, number>; } catch { return {}; } };
/** La dernière ouverture travaillée, et dans chaque ouverture la dernière variante : c'est là que « Apprendre » reprend. */
const LAST = 'cd_open_last', LASTV = 'cd_open_var_';
/** Où en est une ligne. Une ligne déjà apprise dans l'ancien cours compte comme apprise, même si une de ses positions n'a pas d'état à elle. */
const statusL = (l: OpeningLine): LineStatus => { const s = statusOfLine(l.ids, st); return s === 'new' && store.state.br[l.line]?.clean ? 'done' : s; };
/** Où en est une ligne du cours, par son identifiant (page d'une ouverture). */
export const lineStatus = (l: OpeningLine): LineStatus => statusL(l);
const nextNew = (lines: OpeningLine[]) => lines.find(l => statusL(l) === 'new');
/** La ligne à apprendre dans une ouverture : dans la variante où tu es s'il lui en reste, sinon dans la première qui en a. */
function nextIn(ids: string[]): { v: Variant; vi: number; l: OpeningLine } | null {
  const V = variantsOf(ids), last = getLS(LASTV + ids[0]), order = [...V.keys()].sort((a, b) => Number(V[b].name === last) - Number(V[a].name === last));
  for (const vi of order) { const l = nextNew(V[vi].lines); if (l) return { v: V[vi], vi, l }; }
  return null;
}
export const getLastOpening = () => getLS(LAST);

/* ---------- les ouvertures et leurs lignes ---------- */

interface Family { name: string; ids: string[] }
/** Les ouvertures (familles de cours) : fournies par l'onglet Ouvertures, qui sait les regrouper. */
let families: () => Family[] = () => [];
export const registerFamilies = (f: typeof families) => { families = f; };
const SYS_NAME = new Map(REP.blocs.flatMap(b => b.systemes.map(s => [s.id, s.titre] as const)));
export const famOf = (sysId: string): Family => families().find(f => f.ids.includes(sysId)) ?? { name: SYS_NAME.get(sysId) ?? '', ids: [sysId] };
/** Où tu en es dans une ouverture : ses lignes, combien sont apprises, lesquelles sont à revoir, laquelle vient ensuite. */
function progress(ids: string[]) {
  const lines = openingLines(ids), done = lines.filter(l => statusL(l) !== 'new').length;
  return { lines, total: lines.length, done, review: linesToReview(lines, st), next: nextIn(ids) };
}
/** L'ouverture que « Apprendre » reprend : la dernière travaillée s'il lui reste une ligne, sinon la plus jouée qui en a une. */
function currentOpening(): Family | null {
  const fams = families().filter(f => nextNew(openingLines(f.ids))), last = getLS(LAST);
  const weight = (f: Family) => f.ids.reduce((a, id) => a + trunkOf(id).reduce((x, c) => x + c.p, 0), 0);
  return fams.find(f => f.ids.includes(last)) ?? fams.sort((a, b) => weight(b) - weight(a))[0] ?? null;
}
/** Toutes les lignes à revoir, toutes ouvertures confondues. */
const allReview = () => families().flatMap(f => linesToReview(openingLines(f.ids), st));
/** Les positions apprises où ta dernière partie a joué un coup moins bon que le cours, de la plus récente à la plus ancienne. */
function slips(): Meet[] {
  const out: Meet[] = [];
  for (const [id, evs] of played()) { const m = slipOf(own(id), evs); if (m && lineThrough(m)) out.push(m); }
  return out.sort((a, b) => b.t - a.t);
}
/** La ligne qui fait rejouer une position, dans son ouverture. */
const lineThrough = (m: Meet) => { const f = famOf(m.sys), l = openingLines(f.ids).find(x => x.ids.includes(m.id)); return l ? { f, l } : null; };
/** Pour la page d'une ouverture : ta dernière erreur de ligne en partie, tant que tu ne l'as pas rejouée et qu'elle a moins d'un mois. */
export function slipPlan(ids: string[]): { name: string; played: string; course: string; opp: string; t: number; thumb: string } | null {
  const m = slips().find(x => ids.includes(x.sys)); if (!m || Date.now() - m.t > 30 * 864e5) return null;
  const g = store.games.find(x => x.id === m.game), c = new Chess(); if (g) for (const san of g.sans.slice(0, m.ply)) { try { c.move(san); } catch { break; } }
  return { name: famOf(m.sys).name, played: numbered(m.ply, m.san), course: numbered(m.ply, m.want), opp: m.opp, t: m.t, thumb: g ? miniFen(c.fen(), g.color) : '' };
}

/* ---------- la preuve : ce que tu apprends, dans tes parties ---------- */
/** Le bon coup en partie, sur les positions apprises (avant, après) et les autres. */
export const proof = (ids?: string[]): Proof => proofOf(played(), own, ids && new Set(ids));
/** Le jour où tu as commencé à apprendre une ouverture, à partir de ton 3e coup. */
export function learnedSince(ids: string[]): number | null {
  let t: number | null = null; for (const l of openingLines(ids)) for (const id of l.ids.slice(2)) { const x = learnedAt(own(id)); if (x && (t == null || x < t)) t = x; } return t;
}
/** La position jamais apprise que tu rates le plus en partie (deux fois au moins), et la ligne qui l'enseigne. */
export function missedLine(): { href: string; where: string; move: string; n: number } | null {
  let best: { m: Meet; n: number } | null = null;
  for (const [id, evs] of played()) { if (own(id)) continue; const miss = evs.filter(e => !e.ok && e.ply >= 4), m = miss[miss.length - 1]; if (miss.length < 2 || (best && best.n >= miss.length) || !m || !lineThrough(m)) continue; best = { m, n: miss.length }; }
  const x = best && lineThrough(best.m); return x ? { href: `#/seance?l=${x.l.line}`, where: x.f.name, move: numbered(best!.m.ply, best!.m.want), n: best!.n } : null;
}

/* ---------- ce que les autres pages en montrent ---------- */

/** Le socle : « Réviser » s'il y a des lignes à revoir, et « Apprendre », qui dit dans quelle ouverture et quelle ligne. */
function dock(learn: { sys: string; where: string; rank: number; total: number } | null, review: number, reviewHref: string, play?: string): string {
  const go = learn ? `<a class="btn pri cgo" href="#/seance?a=${learn.sys}"><b>Apprendre</b><small>${esc(learn.where.length > 14 || /^Ligne \d/.test(learn.where) ? learn.where : `${learn.where} · ligne ${learn.rank} sur ${learn.total}`)}</small></a>`
    : review ? `<a class="btn pri cgo" href="${reviewHref}"><b>Réviser</b><small>${plural(review, 'ligne')} à revoir</small></a>`
    : '<span class="btn pri cgo calm"><b>Tout est appris</b><small>Rejoue une ligne quand tu veux</small></span>';
  const rv = learn && review ? `<a class="btn cside" href="${reviewHref}">${icon('restart')}Réviser<i class="ccnt">${review}</i></a>` : '';
  return `<div class="cdock">${play ? `<a class="btn cside" href="${play}">${icon('rook')}Jouer</a>` : ''}${rv}${go}</div>`;
}
/** Ce que « Apprendre » lancerait dans une ouverture : sa variante, et le rang de la ligne dans cette variante. `named` : on rappelle le nom de l'ouverture. */
const learnOf = (f: Family | null, named = true) => { const n = f ? nextIn(f.ids) : null; return f && n ? { sys: f.ids[0], where: named ? (f.name.length + n.v.name.length > 30 ? f.name : `${f.name}, ${n.v.name}`) : n.v.name.length > 30 ? `Ligne ${n.v.lines.indexOf(n.l) + 1} sur ${n.v.lines.length}` : n.v.name, rank: n.v.lines.indexOf(n.l) + 1, total: n.v.lines.length } : null; };
/** Ce que tu tires d'une ligne, en un mot. */
const GAIN = { win: ['Gagnant', 'win'], plus: ['Avantage', 'plus'], edge: ['Petit plus', 'edge'], even: ['Égalité', 'even'], less: ['À défendre', 'less'] } as const;
const gainTag = (g: keyof typeof GAIN, e?: number) => `<span class="gain g-${GAIN[g][1]}">${e != null && e >= 3000 ? 'Mat' : `${GAIN[g][0]}${e == null ? '' : ` ${pawns(e)}`}`}</span>`;
const ROLE = { main: 'Ligne principale', punish: 'Réfutation', side: 'Autre réponse' } as const;
/** Les fautes adverses, avec les mots, les signes et les couleurs de l'analyse de tes parties. */
const SLIP: Record<SlipKind, [string, string]> = { inacc: ['une imprécision', '?!'], mistake: ['une erreur', '?'], blunder: ['une gaffe', '??'] };
const slipSign = (k: SlipKind) => `<span class="cls c-${k}"><i>${SLIP[k][1]}</i></span>`;
const roleOf = (x: LineValue) => (x.role === 'punish' && x.slip?.k === 'inacc' ? 'Imprécision' : ROLE[x.role]);
/** Où tu en es, idée par idée : la ligne principale de chacune est-elle sue ? (Une idée sans ligne principale compte par sa première réfutation.) */
export function mainLines(ids: string[]): { ok: boolean }[] {
  return variantsOf(ids).filter(v => v.idea).map(v => ({ ok: statusL(v.lines[0]) !== 'new' }));
}
/** Ce que tu sais, en une barre qui se remplit de vert : la même sur la liste des ouvertures et sur chaque variante. */
export const knownBar = (done: number, total: number): string => `<span class="obar" role="img" aria-label="${done} sur ${total}"><i style="--w:${total ? Math.round(100 * done / total) : 0}%"></i></span>`;
/** « 1 partie sur 4 » : une part lue comme on la dit. */
const oneIn = (part: number) => (part >= 67 ? 'Presque toujours' : part >= 40 ? '1 partie sur 2' : `1 partie sur ${Math.round(100 / part)}`);
/* ---------- la page d'une ouverture : ses variantes, et dans chacune ses lignes ---------- */

const PILL = { new: ['À apprendre', 'new'], done: ['Apprise', 'ok'], due: ['À revoir', 'due'] } as const;
/**
 * La page d'une ouverture : un chiffre, puis ses variantes (de la plus jouée contre toi à la plus rare) avec leurs lignes par leur nom.
 * On touche une ligne pour la jouer, le ▶ d'une variante pour y apprendre la ligne suivante. En bas : Apprendre, Réviser, Jouer.
 */
/**
 * Le fil : l'ouverture par idées. Une idée = la position qui la montre, ce qu'il faut comprendre, ses lignes, puis des positions où la
 * reconnaître. En bas, un seul bouton : l'app sait quoi faire ensuite (revoir, apprendre, reconnaître), sans changer d'ouverture.
 */
function viewThread(root: HTMLElement, ids: string[]) {
  const V = variantsOf(ids).filter(v => v.idea), base = V.flatMap(v => v.lines).filter(l => !l.rare), p = { ...progress(ids), done: base.filter(l => statusL(l) !== 'new').length, total: base.length }, self = `#/o/${ids[0]}?v=lignes`, here = encodeURIComponent(self), step = nextStep(ids, self), side = BR[V[0].lines[0].line].bloc.side;
  const all = variantsOf(ids);
  const key = (v: Variant) => { const w = essaysOf(v, all, [])[0]; if (!w) return ''; const g = new Chess(); for (const m of w.sans!) tryMove(g, m); tryMove(g, uciToObj(w.card.uci)); return miniFen(g.fen(), side).replace(/class="mini( cthumb)?"/, 'class="mini cthumb"'); };
  const val = valuesOf(ids), M = mainLines(ids);
  const row = (l: OpeningLine) => { const s = statusL(l), [label, cls] = PILL[s], x = val.get(l.line)!, br = BR[l.line].br;
    const sub = x.slip ? `${slipSign(x.slip.k)} ${rich(numbered(x.slip.at, br.moves[x.slip.at].san))}` : x.role === 'main' ? 'Ligne principale' : '';
    return `<a class="ov-line" href="#/seance?l=${l.line}&r=${here}"><span class="ov-m s-${cls}" aria-hidden="true">${s === 'new' ? '' : icon(s === 'done' ? 'check' : 'refresh')}</span><span class="ov-t"><b>${tight(esc(br.titre))}</b>${sub ? `<small${x.slip ? ' class="err"' : ''}>${sub}</small>` : ''}</span>${gainTag(x.gain)}<span class="sr">${label}</span></a>`; };
  // toucher la variante la lance ; la flèche à droite montre ses lignes
  const idea = (v: Variant, i: number) => { const L = v.lines.filter(l => !l.rare), X = v.lines.filter(l => l.rare), ok = essayDone(ids[0], i), done = L.filter(l => statusL(l) !== 'new').length, next = nextNew(L);
    const href = next || ok ? `#/seance?l=${(next ?? L[0]).line}&r=${here}` : `#/seance?e=${ids[0]}&v=${i}&r=${here}`;
    return `<details class="ov fil"><summary aria-label="Les lignes : ${esc(v.name)}"><a class="fil-a" href="${href}">${key(v)}<span class="rp-body"><b>${tight(esc(v.name))}${v.slip ? ` ${slipSign(v.slip.k)}` : ''}</b><span class="fil-m">${gainTag(val.get(L[0].line)!.gain)}${v.idea!.part ? `<small>${oneIn(v.idea!.part)}</small>` : ''}</span>${knownBar(done, L.length)}</span></a><span class="ov-c" aria-hidden="true">${icon('chev')}</span></summary>
      <div class="ov-lines"><p class="fil-i">${tight(esc(v.idea!.idee))}</p>${L.map(row).join('')}<a class="ov-line fil-e" href="#/seance?e=${ids[0]}&v=${i}&r=${here}"><span class="ov-m s-${ok ? 'ok' : 'new'}" aria-hidden="true">${ok ? icon('check') : ''}</span><span class="ov-t"><b>Reconnaître l'idée</b></span></a>${X.length ? `<details class="fil-x"><summary>${plural(X.length, 'ligne rare', 'lignes rares')}<span class="ov-c" aria-hidden="true">${icon('chev')}</span></summary>${X.map(row).join('')}</details>` : ''}</div></details>`; };
  const rv = p.review.length, pri = rv ? { href: `#/seance?rv=${ids[0]}&r=${here}`, label: 'Continuer', sub: `D'abord ${plural(rv, 'ligne')} à revoir` } : step ? { ...step, label: 'Continuer', sub: step.label === 'Reconnaître l\'idée' ? `Reconnaître : ${step.sub}` : step.sub } : null;
  root.innerHTML = `<div class="tlist ol op"><h2 class="rp-h">Variantes<small>${M.filter(m => m.ok).length} sur ${M.length}</small></h2><div class="surf rp-card">${V.map(idea).join('')}</div></div>
    <div class="cdock">${pri ? `<a class="btn cside" href="#/arena/${ids[0]}?r=${here}">${icon('rook')}Jouer</a><a class="btn pri cgo" href="${pri.href}"><b>${pri.label}</b><small>${esc(pri.sub)}</small></a>` : `<a class="btn pri cgo" href="#/arena/${ids[0]}?r=${here}"><b>Jouer l'ouverture</b><small>Tout est appris</small></a>`}</div>`;
}
export function viewOpening(root: HTMLElement, systems: System[]) {
  if (filOf(systems.map(s => s.id))) return viewThread(root, systems.map(s => s.id));
  const ids = systems.map(s => s.id), p = progress(ids), V = variantsOf(ids), here = encodeURIComponent(`#/o/${ids[0]}?v=lignes`), open = nextIn(ids)?.vi ?? -1;
  const MARK = { new: '', done: icon('check'), due: icon('refresh') } as const;
  const row = (l: OpeningLine) => { const n = plainName(BR[l.line].br.titre), s = statusL(l), [label, cls] = PILL[s];
    return `<a class="ov-line" href="#/seance?l=${l.line}&r=${here}"><span class="ov-m s-${cls}" aria-hidden="true">${MARK[s]}</span>
      <span class="ov-t"><b>${esc(n.title)}</b>${n.detail && /\d/.test(n.detail) ? `<small>${esc(n.detail)}</small>` : ''}</span>${s === 'new' ? `<span class="sr">${label}</span>` : `<span class="ov-s s-${cls}">${label}</span>`}</a>`; };
  // une variante = une ligne de la même grammaire que la liste : à gauche ce que tu rencontres, au milieu son nom, à droite tes lignes apprises
  const share = (f: number | undefined) => (f == null ? '<b>–</b>' : `<b>${f < 0.01 ? '< 1' : Math.round(100 * f)}<i> %</i></b>`);
  const vrow = (v: Variant, vi: number) => { const done = v.lines.filter(l => statusL(l) !== 'new').length, more = done < v.lines.length;
    return `<details class="ov"${vi === open ? ' open' : ''}><summary><span class="rp-n">${share(v.f)}</span>
      <span class="rp-body"><b>${esc(v.name)}</b>${v.moves ? `<small>${esc(v.moves)}</small>` : ''}</span><span class="ov-c" aria-hidden="true">${icon('chev')}</span>
      ${more ? `<a class="rp-go" href="#/seance?a=${ids[0]}&v=${vi}&r=${here}" aria-label="Apprendre la ligne suivante : ${esc(v.name)} (${done} sur ${v.lines.length} apprises)">${icon('play')}<small>${done} sur ${v.lines.length}</small></a>`
        : `<span class="rp-go done" aria-label="${done} sur ${v.lines.length} apprises">${icon('check')}<small>${done} sur ${v.lines.length}</small></span>`}</summary>
      <div class="ov-lines">${v.lines.map(row).join('')}</div></details>`; };
  const sum = `<div class="surf op-sum"><div><small>Lignes apprises</small><b>${p.done} sur ${p.total}</b><span class="obar" aria-hidden="true"><i style="--w:${p.total ? Math.round(100 * p.done / p.total) : 0}%"></i></span></div></div>`;
  root.innerHTML = `<div class="tlist ol op">
    ${p.total ? `${sum}<h2 class="rp-h">Variantes<small>part des parties · lignes apprises</small></h2><div class="surf rp-card">${V.map(vrow).join('')}</div>
      <p class="onote">Part des parties : d'après les parties Lichess de ton niveau. Un tiret : pas de mesure.</p>` : '<p class="onote">Cette ouverture n\'a pas encore de ligne.</p>'}</div>
    ${dock(learnOf({ name: '', ids }, false), p.review.length, `#/seance?rv=${ids[0]}`)}`;
}

/* ---------- jouer des lignes ---------- */

/** Le coup adverse, dit par le coach : sa fréquence quand on la connaît, et son écart avec le meilleur coup quand il y en a un. */
function viaText(num: string, v: Via | undefined): string {
  if (!v || !v.f) return `Il joue ${num}.`;
  if (v.q === 'best') return `Il joue ${num} (${v.f} %) : rare, mais le meilleur coup.`;
  return `Il joue ${num} (${v.f} % des parties).`;
}
/**
 * Deux flèches dans la barre du haut : la ligne d'avant et la ligne d'après dans l'ouverture, variante après variante.
 * Le même geste partout où l'on est « dans » une ligne (la jouer, la voir) : plus besoin de revenir à la liste.
 */
function lineNav(lineId: string | undefined, ids: string[], href: (id: string) => string) {
  const slot = document.getElementById('hright'); if (!slot) return;
  const flat = openingLines(ids), i = lineId ? flat.findIndex(l => l.line === lineId) : -1;
  if (i < 0 || flat.length < 2) { slot.innerHTML = ''; return; }
  const a = (l: OpeningLine | undefined, ic: string, label: string) => (l
    ? `<a class="iconbtn lnav" href="${href(l.line)}" aria-label="${label} : ${esc(lineTitle(BR[l.line].br.titre))}">${icon(ic)}</a>`
    : `<span class="iconbtn lnav off" aria-hidden="true">${icon(ic)}</span>`);
  slot.innerHTML = a(flat[i - 1], 'back', 'Ligne précédente') + a(flat[i + 1], 'chev', 'Ligne suivante');
  // on remplace la page au lieu d'empiler : « Retour » ramène à la liste, pas à la ligne d'avant
  slot.onclick = e => { const x = (e.target as HTMLElement).closest<HTMLAnchorElement>('a.lnav'); if (x) { e.preventDefault(); redirect(x.getAttribute('href')!); } };
}
/** Une ligne à jouer : ses positions, les coups adverses, l'ouverture et la variante où elle est rangée, son rang dans la variante. */
interface Run { path: TrunkCard[]; opp: (Via | undefined)[]; fam: Family; v: Variant | null; rank: number; total: number; fresh: boolean; line?: string }
function runOf(l: OpeningLine, fam: Family): Run | null {
  const p = playable(l), v = variantsOf(fam.ids).find(x => x.lines.includes(l)) ?? null; if (!p) return null;
  const same = v ? v.lines.filter(x => !!x.rare === !!l.rare) : [];
  return { ...p, fam, v, rank: same.indexOf(l) + 1, total: same.length, fresh: statusL(l) === 'new', line: l.line };
}
/* ---------- le fil : ce qui vient ensuite ---------- */

/** Les positions à reconnaître d'une idée sont un exercice : il se retient et revient comme une position du cours. */
const essayId = (sys: string, vi: number) => `e:${sys}:${vi}`;
const essayDone = (sys: string, vi: number) => !!store.state.trunk?.[essayId(sys, vi)]?.done;
/**
 * L'étape suivante d'une ouverture qui a un fil : la prochaine ligne de l'idée où tu es, puis ses positions à reconnaître, puis l'idée d'après.
 * L'app choisit, et on ne quitte pas l'ouverture. `null` : tout est fait.
 */
function nextStep(ids: string[], back: string, from?: number): { href: string; label: string; sub: string } | null {
  const V = variantsOf(ids), last = getLS(LASTV + ids[0]), at = from ?? Math.max(0, V.findIndex(v => v.name === last)), r = `r=${encodeURIComponent(back)}`;
  // les lignes rares attendent que toutes les autres soient sues
  for (const rare of [false, true]) for (let k = 0; k < V.length; k++) { const vi = (at + k) % V.length, v = V[vi]; if (!v.idea) continue; const L = v.lines.filter(x => !!x.rare === rare), l = nextNew(L), done = L.filter(x => statusL(x) !== 'new').length;
    if (l) return { href: `#/seance?l=${l.line}&${r}`, label: k ? 'Variante suivante' : 'Ligne suivante', sub: `${v.name}, ${rare ? 'rare ' : ''}${done + 1} sur ${L.length}` };
    if (!essayDone(ids[0], vi)) return { href: `#/seance?e=${ids[0]}&v=${vi}&${r}`, label: 'Reconnaître l\'idée', sub: v.name }; }
  return null;
}
export interface SessionScope { /** Les positions à reconnaître d'une idée (`variant`) de cette ouverture. */ essay?: string; learn?: string; variant?: number; review?: string; only?: string; line?: string; back?: string }
/**
 * Jouer des lignes. `learn` : la ligne suivante d'une ouverture (puis la suivante, tant que tu continues) ;
 * `review` : les lignes à revoir d'une ouverture, ou de toutes (`all`) ; `only` ou `line` : une ligne choisie dans la liste.
 * Chaque ligne se joue depuis le coup 1 ; `header` met à jour le titre et le sous-titre de la page.
 */
export function mountTrunkSession(root: HTMLElement, header: (title: string, sub: string) => void, scope: SessionScope = {}): () => void {
  const mode: 'learn' | 'review' | 'play' | 'essay' = scope.essay ? 'essay' : scope.review ? 'review' : scope.only || scope.line ? 'play' : 'learn';
  /** L'ouverture où l'on est (pour enchaîner sur « Ligne suivante »), et les lignes à jouer maintenant. */
  let fam: Family | null = null, runs: Run[] = [];
  if (mode === 'review') {
    if (scope.review === 'slips') { const seenLine = new Set<string>();   // les lignes où une de tes parties s'est trompée, une fois chacune
      runs = slips().map(lineThrough).filter((x): x is NonNullable<typeof x> => !!x && !seenLine.has(x.l.key) && !!seenLine.add(x.l.key)).map(x => runOf(x.l, x.f)).filter((r): r is Run => !!r).slice(0, 12); }
    else { const fams = scope.review === 'all' ? families() : [famOf(scope.review!)];
      runs = fams.flatMap(f => linesToReview(openingLines(f.ids), st).map(l => runOf(l, f))).filter((r): r is Run => !!r).slice(0, 12); }
    // dans le désordre : deux lignes voisines à la suite soufflent la réponse
    for (let i = runs.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [runs[i], runs[j]] = [runs[j], runs[i]]; }
  } else if (mode === 'essay') { fam = famOf(scope.essay!); const v = variantsOf(fam.ids)[scope.variant ?? 0], r = v?.idea ? runOf(v.lines[0], fam) : null; if (r) runs = [r];
  } else if (mode === 'play') {
    const card = scope.only ? cardById(scope.only) : undefined, sys = card?.sys ?? (scope.line ? BR[scope.line]?.sys.id : undefined);
    if (sys) { fam = famOf(sys); const lines = openingLines(fam.ids), l = lines.find(x => x.key === (card ? `c:${card.id}` : `l:${scope.line}`));
      let r = l ? runOf(l, fam) : null;
      // pas dans la liste (une position au milieu d'une ligne, une ligne du cours rangée sous une autre) : on la joue quand même
      if (!r && card) { const path = pathTo(card); r = { path, opp: path.map(c => c.via), fam, v: null, rank: 0, total: 0, fresh: false }; }
      if (!r && scope.line) { const cl = courseLines(sys).find(x => x.id === scope.line); if (cl) r = { path: cl.path, opp: cl.opp, fam, v: null, rank: 0, total: 0, fresh: false }; }
      if (r) runs = [r]; }
  } else { fam = scope.learn ? famOf(scope.learn) : currentOpening();
    // la variante demandée (le ▶ d'une variante), sinon celle où tu en es
    const V = fam ? variantsOf(fam.ids) : [], pick = scope.variant != null && V[scope.variant] ? nextNew(V[scope.variant].lines) : undefined, nx = pick ?? (fam ? nextIn(fam.ids)?.l : undefined);
    const r = nx && fam ? runOf(nx, fam) : null; if (r) runs = [r]; }
  if (fam) setLS(LAST, fam.ids[0]);
  if (fam && mode !== 'review' && runs[0]?.v) setLS(LASTV + fam.ids[0], runs[0].v.name);
  const back = scope.back ?? (fam ? `#/o/${fam.ids[0]}?v=lignes` : '#/rep');
  root.innerHTML = `<div class="trainer cours tsess"><div class="tboard">${evalBar('w')}<div id="board"></div><div class="stepper" id="stepper"></div></div>
    <div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div id="tx"></div><div class="actions" id="actions"></div></div><div id="xp" hidden></div></div></div>`;
  coachUnderBoard($('.tsess', root), $('#coach', root));
  const coach = $('#coach', root), actions = $('#actions', root), tx = $('#tx', root), stepper = $('#stepper', root), sess = $('.tsess', root);
  const res = new Map<string, boolean>();   // sur toute la séance : le premier essai de chaque position, pour le bilan
  let si = 0, R: Run, ki = 0, C: TrunkCard, game = new Chess(), last: Move | null = null, marks: boolean[] = [], shownMarks = 0, faults = 0;
  let phase: 'auto' | 'ask' | 'fix' | 'plan' | 'done' = 'auto', tries = 0, hinted = 0, edge: Via | undefined, alive = true, swap = false, praise: { lead: string; idea: string } | null = null;
  /** Les écarts posés après la ligne, celui où l'on est (-1 : dans la ligne), et ce que tu y as répondu. */
  let su: Suite[] = [], sq = -1, sp = 0, want = '', ifs: WhatIf[] = [], iq = -1, ik = 0, ifRes: boolean[] = [];
  /** Une ouverture qui a un fil : la fin d'une ligne mène à l'étape suivante. */
  const thread = () => !!R.v?.idea && mode !== 'review';
  let intro = '';
  /** Ce que vaut la ligne : son rôle et ce que tu en tires. Le coach le dit au départ et à la fin, pas en révision (le nom soufflerait la réponse). */
  const value = () => (R.line && R.v?.idea ? valuesOf(R.fam.ids).get(R.line) : undefined);
  const roleTags = () => { const x = value(); return x ? `<span class="ctags"><span class="gain role">${roleOf(x)}</span>${gainTag(x.gain, x.e)}</span>` : ''; };
  // la leçon : la première fois, l'échiquier montre chaque coup nouveau, et le coach dit pourquoi ; rien n'est noté, puis on rejoue de mémoire
  let guided = false, fresh = new Set<string>();
  const showMove = () => board.demo(C.uci.slice(0, 2), C.uci.slice(2, 4));
  const timers = new Set<number>(), wait = (ms: number) => new Promise<void>(r => { const t = window.setTimeout(() => { timers.delete(t); r(); }, ms); timers.add(t); });
  const board = new Board($('#board', root), { movable: () => (XS.active() ? XS.active()!.movable() : phase === 'ask' || phase === 'fix' || phase === 'plan' ? C.side : null), onMove: m => (XS.active() ? XS.active()!.onMove(m) : attempt(m)),
    onDead: (_, side) => { if (XS.active()) return; if (side) board.only(C.side); else if (phase === 'done') nudge(actions.querySelector('.btn.pri')); } });
  /**
   * L'explorateur, par le bouton de la barre du haut, quand c'est à toi de jouer : la position du moment, l'avis du moteur, tes propres coups.
   * Pendant la leçon il montre aussi la suite de la ligne ; de mémoire il ne la montre pas, et la position compte comme vue avec de l'aide.
   */
  const XS = explorerSlot(board, () => $('.tmain', root), () => $('#xp', root), () => {
    const done = game.history(), all = guided && R.line ? BR[R.line].br.moves.map(m => m.san) : done;
    if (!guided && phase === 'ask') hinted = 2;
    return { fen: new Chess().fen(), orient: R.path[0].side, lines: [{ label: guided ? 'La ligne du cours' : 'La ligne jusqu\'ici', sans: all }], start: done.length };
  }, () => { board.set(game, R.path[0].side, last); if (phase === 'fix' || (phase === 'ask' && guided && fresh.has(C.id))) showMove(); });
  const MOOD: Record<string, Mood> = { you: 'talk', ok: 'happy', bad: 'oops', '': 'idle' };
  const say = (cls: string, lead: string, why: string) => { coach.innerHTML = coachSay(MOOD[cls] ?? 'idle', `<p class="lead ${cls}">${lead}</p>${why ? `<p class="why">${why}</p>` : ''}`); coach.querySelectorAll('.lead,.why').forEach(e => swapIn(e)); };
  /** Un trait par coup de la ligne : fait (juste ou raté), en cours, à venir. */
  const steps = () => { stepper.innerHTML = (mode === 'essay' ? [] : R.path).map((_, k) => `<i class="${k < marks.length ? (marks[k] ? 'ok' : 'bad') + (k === marks.length - 1 && marks.length > shownMarks ? ' new' : '') : k === ki ? 'cur' : ''}"></i>`).join('') + ifs.map((_, j) => `<i class="q ${j < ifRes.length ? (ifRes[j] ? 'ok' : 'bad') : j === iq ? 'cur' : ''}"></i>`).join(''); shownMarks = marks.length; };
  /** Le numéro du dernier coup joué sur le plateau, façon « 3.Bc4 » ou « 3…e6 ». */
  const lastNum = () => (last ? numbered(game.history().length - 1, last.san) : '');
  const seeLine = (line: string) => `<a class="btn" href="#/l/${line}/explore?r=${encodeURIComponent(location.hash)}">Voir la ligne</a>`;

  function startRun(memory = false) {
    if (si >= runs.length) return finish();
    R = runs[si]; ki = 0; marks = []; faults = 0; game = new Chess(); last = null; edge = undefined; praise = null; swap = false; ifs = []; iq = -1; ifRes = []; tx.innerHTML = '';
    if (!memory) fresh = new Set(R.path.filter(c => { const x = st(c.id); return !x || !x.reps; }).map(c => c.id));
    // une ligne déjà apprise dans l'ancien cours est affichée « Apprise » : pas de leçon, on la joue de mémoire
    guided = !memory && mode !== 'review' && fresh.size > 0 && !(R.line && store.state.br[R.line]?.clean);
    title(mode === 'review' ? -1 : 0);
    board.set(game, R.path[0].side, null); actions.className = 'actions'; actions.innerHTML = '';
    if (mode === 'essay') { const V = variantsOf(R.fam.ids); ifs = essaysOf(R.v!, V, store.games.filter(g => g.color === R.path[0].side)); if (!ifs.length) return finish(); return void askIf(0); }
    // chaque ligne se joue depuis le coup 1, à chaque fois, et c'est toi qui joues : c'est en le refaisant que le début s'imprime
    intro = thread() && guided && R.line ? BR[R.line].br.intro ?? '' : '';
    steps(); setEval(root, R.path[0].side === 'w' ? 25 : -25, R.path[0].side);
    if (mode === 'learn' || mode === 'play') lineNav(R.line, R.fam.ids, id => `#/seance?l=${id}&r=${encodeURIComponent(back)}`);
    void advance();
  }
  /**
   * Le titre. En révision, le nom de la ligne soufflerait la réponse : il n'apparaît que quand les coups joués ne laissent plus
   * qu'une ouverture, puis qu'une variante. On s'arrête à ton coup d'avant : certaines variantes portent le nom du coup à trouver.
   * `at` : la position atteinte, -1 au départ.
   */
  function title(at: number) {
    const whole = R.v && R.v.name !== 'Autres lignes' ? R.v.name : R.fam.name;
    if (mode === 'essay') { header('Reconnaître l\'idée', R.v!.name); return; }
    if (mode !== 'review') { const nm = R.line ? BR[R.line].br.nom : undefined, [big, ...rest] = (nm ?? R.fam.name).split(', '), full = rest.join(', '), under = !rest.length ? whole : full.length <= 24 ? full : rest[0], n = R.rank ? ` (${R.rank} sur ${R.total})` : '';
      // le nom d'abord : le compte ne vient que s'il tient sur la même ligne
      header(big, (/^[a-h][1-8]/.test(under) ? under : under[0].toUpperCase() + under.slice(1)) + (under.length + n.length <= 24 ? n : '')); return; }
    let sub = at >= R.path.length ? whole : '';
    if (!sub && at >= 1) { const id = R.path[at - 1].id, fams = scope.review === 'all' || scope.review === 'slips' ? families().filter(f => openingLines(f.ids).some(l => l.ids.includes(id))) : [R.fam];
      if (fams.length === 1) { const vs = variantsOf(R.fam.ids).filter(v => v.lines.some(l => l.ids.includes(id))); sub = vs.length === 1 ? whole : R.fam.name; } }
    header(`Révision ${si + 1} sur ${runs.length}`, sub || (R.path[0].side === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'));
  }
  /** La fin de la ligne, dite par le coach : ce que tu as, pourquoi, et le plan, dont les coups se dessinent sur l'échiquier. */
  const ending = (lead: string, cls: string) => { const br = R.line ? BR[R.line].br : undefined, f = br?.fin;
    say(cls, `<span>${lead}</span>${value() ? gainTag(value()!.gain, value()!.e) : ''}`, `${esc(f?.pourquoi ?? br?.bilan ?? '')}${f ? `</p><p class="why"><b class="plan-t">Ton plan.</b> ${esc(f.plan)}` : ''}`);
    if (f?.coups.length) board.plan(f.coups.map(u => ({ from: u.slice(0, 2), to: u.slice(2, 4) }))); };
  /** La faute qu'il vient de faire, sur le chemin de la ligne : ?!, ? ou ??, avec les seuils de l'analyse de tes parties. */
  const slip = () => (edge ? slipBetween(R.path[ki - 1]?.id, C.id) : undefined);
  /** La barre d'évaluation : la position où tu dois jouer, ou celle après ton coup. */
  const gauge = (id: string, after: 0 | 1) => setEval(root, evalAt(id, after), R.path[0].side);
  /** Sa faute sur le plateau : le signe habituel, sur la case de son coup. */
  const flag = (s: Slip | undefined) => { if (s && last) board.mark({ sq: last.to, text: SLIP[s.k][1], cls: s.k, label: `${SLIP[s.k][0].replace(/^une /, '')} de ton adversaire` }); };
  const slipText = (s: Slip, f = 0) => `${slipSign(s.k)} ${esc(lastNum())} est ${SLIP[s.k][0]}${f ? ` (${f} % des parties)` : ''} : tu passes de ${pawns(s.from)} à ${pawns(s.to)}.`;
  /** Le coup adverse (s'il y en a un), puis à toi. */
  async function advance(): Promise<void> {
    if (!alive) return;
    XS.available(false, 'L\'explorateur revient quand c\'est à toi de jouer.');
    if (ki >= R.path.length) return guided ? endLesson() : endRun();
    C = R.path[ki]; edge = R.opp[ki];
    // là où tout est déjà su, il répond du tac au tac : refaire le début ne coûte que quelques secondes
    if (edge) { await wait(fresh.has(C.id) ? 300 : 140); if (!alive) return; last = tryMove(game, uciToObj(edge.uci)); board.set(game, C.side, last, true);
      // une faute adverse porte sa marque sur sa case, comme dans l'analyse d'une partie
      flag(slip()); }
    gauge(C.id, 0);
    // garde-fou : la position du plateau doit être celle de la fiche
    if (game.fen().split(' ').slice(0, 4).join(' ') !== C.fen.split(' ').slice(0, 4).join(' ')) { game = new Chess(C.fen); last = null; board.set(game, C.side, null); }
    phase = 'ask'; tries = 0; hinted = 0; tx.innerHTML = ''; sess.dataset.card = C.id; steps(); XS.available(true); if (mode === 'review') title(ki);
    /* l'idée de la ligne se lit avant le premier coup : dite sans prévenir, elle semblait parler de la position */ const told = intro ? `Où va cette ligne : ${/^[A-ZÀÉ][a-zà-ü']/.test(intro) ? intro[0].toLowerCase() + intro.slice(1) : intro}` : ''; intro = ''; const lost = slip(), start = !ki && mode !== 'review' ? roleTags() : '';
    const via = start + (told ? esc(told) : lost ? slipText(lost, edge?.f) : last ? esc(viaText(lastNum(), edge)) : 'Ton premier coup.');
    if (guided && fresh.has(C.id)) { const trap = reflexOf(C.id); showMove(); say('you', `<i class="stm ${C.side}"></i>Joue ${esc(numbered(game.history().length, C.san))}`, told ? `${start}</p><p class="why big">${rich(told)}` : !C.idea ? via : `<span class="via">${via}</span></p><p class="why big">${rich(C.idea)}${trap && !lost ? `</p><p class="why">${esc(trapText(trap))}` : ''}`); actions.className = 'actions'; actions.innerHTML = ''; return; }
    // après un coup nouveau trouvé seul : le coach dit en une phrase ce qu'il faisait, pendant que tu cherches le suivant
    if (praise) say('ok', esc(praise.lead), praise.idea.length > 115 && !lost ? rich(praise.idea) : `${rich(praise.idea)}</p><p class="why">${via}`);   // une explication longue garde la bulle pour elle : le coup adverse se voit déjà
    else say('you', `<i class="stm ${C.side}"></i>À toi`, via);
    praise = null; actions.className = 'actions'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button>`;
  }
  /** Note la position (une fois par séance) et l'inscrit sur la frise. Renvoie vrai si la position était nouvelle. */
  function record(ok: boolean): boolean {
    // un écart ne compte que pour une position déjà apprise : le découvrir ici n'est pas l'avoir appris
    if (iq >= 0) { const s0 = st(C.id); ifRes[iq] = ok && ifRes[iq] !== false; if (s0?.reps && shouldReschedule(s0, ok)) { (store.state.trunk ??= {})[C.id] = reviewCard(s0, ok); save(); syncSoon(); } steps(); return true; }
    marks[ki] = ok; if (!ok) faults++;
    const s0 = st(C.id), wasNew = !s0 || !s0.reps;
    if (!res.has(C.id)) { res.set(C.id, ok); if (shouldReschedule(s0, ok)) { (store.state.trunk ??= {})[C.id] = reviewCard(s0, ok); save(); syncSoon(); } }
    steps(); return wasNew;
  }
  /** Le bon coup est sur le plateau : la ligne continue toute seule, sans bouton. Le coach dit l'idée pendant que tu cherches la suite. */
  function settle(ok: boolean, played: Move) {
    phase = 'done'; XS.available(false, 'L\'explorateur revient quand c\'est à toi de jouer.'); const wasNew = record(ok), num = numbered(game.history().length - 1, C.san);
    if (uciOf(played) === C.uci) gauge(C.id, 1);
    if (iq >= 0) return ifDone(ok, uciOf(played) !== C.uci);
    actions.className = 'actions'; actions.innerHTML = '';
    // un autre coup qui se vaut : le coach le dit, le plateau reprend le coup du cours, et la suite est la bonne
    swap = uciOf(played) !== C.uci;
    if (swap) { praise = { lead: 'Ça se joue aussi', idea: `Le cours joue ${num}. ${C.idea}` }; say('ok', praise.lead, rich(praise.idea)); void wait(900).then(() => { if (alive) next(); }); return; }
    praise = C.idea && (wasNew || !ok) ? { lead: ok ? `Bien, ${num} !` : num, idea: C.idea } : null;
    next();
  }
  function attempt(m: Move) {
    if (phase === 'plan') {   // le plan : la flèche montre le coup, rien n'est noté
      if (uciOf(m) !== want) { board.set(game, C.side, last); board.refuse(m); board.demo(want.slice(0, 2), want.slice(2, 4)); return; }
      last = tryMove(game, m); board.set(game, C.side, last, true); setEval(root, su[sq].ev[sp], C.side); sp++; phase = 'auto'; void wait(420).then(() => { if (alive) void planStep(); }); return; }
    // après la réponse montrée : c'est toi qui joues le coup, et la ligne repart
    if (phase === 'fix') {
      if (uciOf(m) !== C.uci) { board.set(game, C.side, last); board.refuse(m); showMove(); return; }
      last = tryMove(game, m); board.set(game, C.side, last, true); gauge(C.id, 1); if (iq >= 0) return ifDone(false); phase = 'done'; praise = null; return next(); }
    if (phase !== 'ask') return;
    const tempt = iq >= 0 ? ifs[iq]?.non?.[m.san] : undefined; if (tempt) { board.set(game, C.side, last); board.refuse(m); tries++; record(false); say('bad', `${esc(numbered(game.history().length, m.san))} ne marche pas ici`, esc(tempt)); actions.className = 'actions tduo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bShow">Réponse</button>`; return; }
    if (guided && iq < 0) {   // la leçon ne note rien : le bon coup fait avancer, l'échiquier te remontre
      if (uciOf(m) !== C.uci) { board.set(game, C.side, last); board.refuse(m); showMove(); return; }
      last = tryMove(game, m); board.set(game, C.side, last, true); gauge(C.id, 1); marks[ki] = true; phase = 'auto'; ki++; void advance(); return; }
    if (trunkOk(C, uciOf(m))) { last = tryMove(game, m); board.set(game, C.side, last, true); board.cheer(m.to); settle(tries === 0 && hinted < 2, m); return; }
    tries++; board.set(game, C.side, last); board.refuse(m);
    if (tries >= 2) return reveal();
    const rf = reflexOf(C.id), why = BR[C.line]?.br.wrong?.[C.k]?.[uciOf(m)] ?? (rf?.uci === uciOf(m) ? trapText(rf) : undefined);   // une faute que tout le monde fait ici : le coach dit pourquoi
    say('bad', why ? 'Erreur classique' : 'Pas ce coup-là', why ? esc(why) : 'Essaie encore une fois.');
    actions.className = 'actions tduo'; actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button><button class="btn" id="bShow">Réponse</button>`;
  }
  /** Deux essais ratés, ou « Réponse » : l'échiquier montre le coup et c'est toi qui le joues. Compté faux. */
  function reveal() {
    tries = Math.max(tries, 1); SFX.bad?.(); record(false); phase = 'fix'; board.set(game, C.side, last); showMove();
    say('', `<i class="stm ${C.side}"></i>Joue ${esc(numbered(game.history().length, C.san))}`, rich(C.idea));
    actions.className = 'actions'; actions.innerHTML = '';
  }
  function hint() { hinted++; if (hinted >= 2) { showMove(); return; } board.hint([C.uci.slice(0, 2)]); }
  function next() {
    if (phase !== 'done') return; phase = 'auto';   // un seul passage par position
    if (swap) { swap = false; game.undo(); last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true); }
    ki++; void advance();
  }
  /** La fin de la leçon : la même ligne, tout de suite, de mémoire. */
  function endLesson() {
    phase = 'done'; steps(); XS.available(true); ending('À l\'arrivée', 'ok');
    su = R.line ? suitesOf(R.line) : []; sq = -1; afterPlan();
  }
  /** Jouer le plan tant qu'il reste une de ses réponses à voir, puis la ligne de mémoire (ou tout de suite, si je préfère). */
  function afterPlan() { const s = su[sq + 1], at = R.path.length * 2 - (R.path[0].side === 'w' ? 1 : 0); actions.className = s ? 'actions tduo' : 'actions';
    actions.innerHTML = s ? `<button class="btn" id="bMem">De mémoire</button><button class="btn pri" id="bPlan">${sq < 0 ? 'Jouer le plan' : `Et ${esc(numbered(at, s.sans[0]))} ?`}</button>` : '<button class="btn pri" id="bMem">Refaire de mémoire</button>'; }
  /** Le plan sur l'échiquier : depuis la fin de la ligne, il répond, et la flèche montre chacun de tes coups jusqu'à ce que la position soit calme. */
  async function playPlan(): Promise<void> {
    const s = su[++sq], me = R.path[0].side; sp = 0; phase = 'auto'; actions.innerHTML = ''; XS.available(false, 'L\'explorateur revient quand c\'est à toi de jouer.');
    rewind(R.path.length - 1); say('you', `<i class="stm ${me}"></i>S'il joue ${esc(numbered(game.history().length, s.sans[0]))}`, ''); await wait(650); if (alive) void planStep();
  }
  async function planStep(): Promise<void> {
    const s = su[sq], me = R.path[0].side; if (sp >= s.sans.length) return planEnd();
    const n = numbered(game.history().length, s.sans[sp]), from = sp ? s.ev[sp - 1] : R.line ? value()?.e : undefined; last = tryMove(game, s.sans[sp]); board.set(game, me, last, true); sp++;
    const to = s.ev[sp - 1], bad = from != null && to != null ? slipOfEvals(from, to) : undefined; flag(bad); setEval(root, to, me);
    if (sp >= s.sans.length) return planEnd();
    const mine = s.sans[sp], text = tell(game, mine, last), g = new Chess(game.fen()), m = tryMove(g, mine)!; want = m.from + m.to + (m.promotion ?? ''); phase = 'plan'; board.demo(m.from, m.to);
    say('you', `<i class="stm ${me}"></i>Joue ${esc(numbered(game.history().length, mine))}`, [text ? esc(text) : '', bad ? `${slipSign(bad.k)} ${esc(n)} est ${SLIP[bad.k][0]}.` : text ? '' : `Il a joué ${esc(n)}.`].filter(Boolean).join('</p><p class="why">'));
  }
  /** Le bout du plan : ce que tu as gagné, en une phrase. */
  function planEnd() {
    phase = 'done'; XS.available(true); const s = su[sq], me = R.path[0].side, e = s.ev[s.ev.length - 1]; say('ok', `<span>Au bout</span>${gainTag(gainOf(e), e)}`, esc(outcome(game, me, e))); afterPlan();
  }
  /** Remet l'échiquier dans la ligne, juste après ton coup de rang `at`. */
  function rewind(at: number, sans?: string[]) { if (sans) { game = new Chess(); last = null; for (const m of sans.slice(0, -1)) last = tryMove(game, m); board.set(game, R.path[0].side, last, true); setEval(root, undefined); return; }
    game = new Chess(); last = null; for (let i = 0; i <= at; i++) { const o = R.opp[i]; if (o) tryMove(game, uciToObj(o.uci)); last = tryMove(game, uciToObj(R.path[i].uci)); } board.set(game, R.path[0].side, last, true); gauge(R.path[at].id, 1); }
  /** La ligne est sue : on revient à un moment où il joue souvent autre chose, il le joue, et c'est à toi de répondre. */
  async function askIf(j: number) {
    phase = 'auto'; iq = j; ik = 0; const w = ifs[j]; tries = 0; hinted = 0; steps(); actions.className = 'actions'; actions.innerHTML = ''; XS.available(false, 'L\'explorateur revient quand c\'est à toi de jouer.');
    rewind(w.at, w.sans); const n = numbered(game.history().length, w.san), bad = w.sans ? undefined : slipBetween(R.path[w.at]?.id, w.card.id), met = w.met ? `Tu l'as déjà eu ${w.met === 1 ? 'une fois' : `${w.met} fois`}. ` : '';
    if (w.sans) say('you', `<i class="stm ${R.path[0].side}"></i>Il joue ${esc(n)}`, 'Regarde ce qui a changé, et trouve le bon coup.');
    else say('you', `<i class="stm ${R.path[0].side}"></i>Et s'il joue ${esc(n)} ?`, `${met}${w.f ? `${w.f} % des joueurs de ton niveau le jouent ici.` : ''}${bad ? ` ${slipSign(bad.k)} C'est ${SLIP[bad.k][0]}, profites-en.` : ''}`);
    await wait(900); if (!alive || iq !== j) return;
    last = tryMove(game, uciToObj(w.uci)); C = w.card; sess.dataset.card = C.id; edge = undefined; board.set(game, C.side, last, true); flag(bad); gauge(C.id, 0);
    if (!w.sans) setLS(ASKED, JSON.stringify({ ...asked(), [C.id]: Date.now() }));
    phase = 'ask'; XS.available(true); actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button>`;
  }
  /** Ta réponse à l'écart, et pourquoi. `other` : un autre coup que celui du cours, aussi bon. */
  function ifDone(ok: boolean, other = false) {
    if (ifs[iq].line) { if (other) { game.undo(); last = tryMove(game, uciToObj(C.uci)); board.set(game, C.side, last, true); } const m = numbered(game.history().length - 1, C.san); praise = { lead: other ? 'Ça se joue aussi' : ok ? `Bien, ${m} !` : m, idea: other ? `Le cours joue ${m}. ${C.idea}` : C.idea }; return void goOn(); }
    phase = 'done'; XS.available(true); const n = numbered(game.history().length - 1, C.san);
    say(ok ? 'ok' : '', other ? 'Ça se joue aussi' : ok ? `Bien, ${esc(n)} !` : esc(n), esc(other ? `Le cours joue ${n}. ${C.idea}` : C.idea) + (ifs[iq].mine ? `</p><p class="why">En partie, tu avais joué ${esc(ifs[iq].mine!.replace(/\.$/, ''))}.` : ''));
    actions.className = 'actions'; actions.innerHTML = `<button class="btn pri" id="bIf">Continuer</button>`;
  }
  /** L'écart continue : il répond, et c'est encore à toi. Un coup que tu n'as jamais appris est montré par la flèche, pas demandé. */
  async function goOn(): Promise<void> {
    const w = ifs[iq], s = w.rest?.[ik]; if (!s) return ifEnd(); ik++; phase = 'auto'; XS.available(false, 'L\'explorateur revient quand c\'est à toi de jouer.'); actions.className = 'actions'; actions.innerHTML = '';
    await wait(500); if (!alive) return;
    const from = C.id; last = tryMove(game, uciToObj(s.via.uci)); C = s.card; sess.dataset.card = C.id; board.set(game, C.side, last, true); const sl = slipBetween(from, C.id); flag(sl); gauge(C.id, 0); edge = undefined; tries = 0; hinted = 0; phase = 'ask'; XS.available(true);
    const told = praise, what = sl ? slipText(sl) : `Il joue ${esc(lastNum())}.`; praise = null;
    if (!st(C.id)?.reps) { showMove(); say('you', `<i class="stm ${C.side}"></i>Joue ${esc(numbered(game.history().length, C.san))}`, `${C.idea ? `${rich(C.idea)}</p><p class="why">` : ''}${what}`); return; }
    say(told ? 'ok' : 'you', told ? esc(told.lead) : `<i class="stm ${C.side}"></i>À toi`, told ? `${rich(told.idea)}</p><p class="why">${what}` : what); actions.innerHTML = `<button class="btn" id="bHint">${icon('bulb')}Indice</button>`;
  }
  /** Le bout de l'écart : ce que tu en tires et le plan, comme à la fin d'une ligne. */
  function ifEnd() {
    phase = 'done'; XS.available(true); const w = ifs[iq], br = w.line ? BR[w.line].br : undefined, f = br?.fin, x = w.line ? valuesOf(R.fam.ids).get(w.line) : undefined, whole = !!br && C.id === openingLines(R.fam.ids).find(l => l.line === w.line)?.ids.at(-1);
    say('ok', `<span>${esc(numbered(w.sans ? 0 : R.path.slice(0, w.at + 1).length * 2 - (C.side === 'w' ? 1 : 0), w.san))}</span>${x ? gainTag(x.gain, x.e) : ''}`, whole && f ? `${esc(f.pourquoi)}</p><p class="why"><b class="plan-t">Ton plan.</b> ${esc(f.plan)}` : esc(praise?.idea || C.idea));
    if (whole && f?.coups.length) board.plan(f.coups.map(u => ({ from: u.slice(0, 2), to: u.slice(2, 4) }))); praise = null;
    actions.className = 'actions'; actions.innerHTML = `<button class="btn pri" id="bIf">Continuer</button>`;
  }
  /** Après le dernier écart : retour au bout de la ligne. */
  function nextIf() { if (iq + 1 < ifs.length) return void askIf(iq + 1); if (mode === 'essay') return endEssay(); iq = ifs.length; rewind(R.path.length - 1); steps(); endRun(); }
  /** Toutes les positions de l'idée sont passées : l'étape suivante du fil, ou recommencer. */
  function endEssay() {
    const good = ifRes.filter(Boolean).length, vi = scope.variant ?? 0, id = essayId(R.fam.ids[0], vi); iq = ifs.length; steps(); markActive();
    (store.state.trunk ??= {})[id] = { ...reviewCard(store.state.trunk?.[id], good === ifs.length), done: true }; save(); syncSoon();
    const nx = nextStep(R.fam.ids, back, vi); say(good === ifs.length ? 'ok' : '', `${good} sur ${ifs.length}`, good === ifs.length ? 'Tu sais quand l\'utiliser, et quand t\'en passer.' : esc(R.v!.idea!.idee));
    actions.className = 'actions tduo even'; actions.innerHTML = `<button class="btn" id="bRedo">Recommencer</button>${nx ? `<a class="btn pri" href="${nx.href}">Continuer</a>` : `<a class="btn pri" href="${back}">Terminer</a>`}`;
  }
  /** La fin d'une ligne : sans faute elle est apprise ; sinon on propose de la refaire. */
  function endRun() {
    phase = 'done'; markActive(); steps(); XS.available(true);
    const back2 = iq >= 0; if (mode === 'review') title(R.path.length);
    praise = null;
    // la suite : en révision, la ligne suivante de la file ; sinon la prochaine ligne à apprendre de la même variante
    const nl = mode !== 'review' && R.v ? nextNew(R.v.lines) : undefined, step = thread() ? nextStep(R.fam.ids, back, variantsOf(R.fam.ids).indexOf(R.v!)) : null, nx = mode === 'review' ? si < runs.length - 1 : !!nl;
    ending(back2 ? 'La ligne s\'arrête ici' : faults ? plural(faults, 'faute') : mode === 'review' ? 'Sans faute' : !nx && R.v ? 'Variante apprise' : R.fresh ? 'Ligne apprise' : 'Sans faute', faults && !back2 ? '' : 'ok');
    if (!faults && !back2) { SFX.done(); }
    actions.className = 'actions tduo';
    // la ligne vient d'être sue : les coups qu'on te joue à la place, deux au plus, dans l'ordre de l'échiquier
    if (!faults && !back2 && mode !== 'review') { ifs = (R.line && R.v ? whatIfs(R.line, R.v, variantsOf(R.fam.ids), R.fam.ids, store.games.filter(g => g.color === R.path[0].side).map(g => g.sans), asked()) : []).slice(0, 2).sort((a, b) => a.at - b.at);
      if (ifs.length) { steps(); actions.innerHTML = `<button class="btn" id="bSkip">Passer</button><button class="btn pri" id="bIf">Et s'il dévie ?</button>`; return; } }
    const go = (pri: boolean) => step ? `<a class="btn${pri ? ' pri' : ''}" href="${step.href}">${step.label}</a>` : `<button class="btn${pri ? ' pri' : ''}" id="bSeg">${nx ? 'Ligne suivante' : 'Terminer'}</button>`;
    // la partie continue : dix coups contre ton niveau depuis la fin de la ligne
    const on = R.line ? suiteUrl(R.line, back, mode === 'review' ? (nx ? location.hash : undefined) : step ? step.href : nl ? `#/seance?l=${nl.line}&r=${encodeURIComponent(back)}` : undefined) : '', suite = (pri: boolean) => (on ? `<a class="btn${pri ? ' pri' : ''}" href="${on}">Jouer la suite</a>` : '');
    actions.innerHTML = faults ? `${go(false)}<button class="btn pri" id="bRedo">Refaire la ligne</button>` : !on ? go(true) : nx || step ? `${suite(false)}${go(true)}` : `${go(false)}${suite(true)}`;
    if (!faults) actions.className = on ? 'actions tduo even' : 'actions';
  }
  /** Après une ligne : la suivante de la file (révision), ou la prochaine à apprendre de la même ouverture ; sinon on sort. */
  function goNext() {
    if (mode === 'review') { si++; return startRun(); }
    const nx = R.v ? nextNew(R.v.lines) : undefined, r = nx ? runOf(nx, R.fam) : null;
    if (!r) { go(back, true); return; }
    runs = [r]; si = 0; startRun();
  }
  /** L'écran de fin : pour une révision terminée, ou quand il n'y avait rien à faire. */
  function finish() {
    phase = 'done'; const total = res.size, good = [...res.values()].filter(Boolean).length, left = mode !== 'review' ? 0 : scope.review === 'slips' ? slips().length : scope.review === 'all' ? allReview().length : linesToReview(openingLines(famOf(scope.review!).ids), st).length;
    const rf = mode === 'review' && scope.review !== 'all' && scope.review !== 'slips' ? famOf(scope.review!) : null, on = rf && filOf(rf.ids) ? nextStep(rf.ids, back) : null;
    let done = 0, all = 0; for (const f of families()) { const p = progress(f.ids); done += p.done; all += p.total; }
    header(total ? 'Révision terminée' : mode === 'review' ? 'Rien à réviser' : 'Tout est appris', total ? plural(runs.length, 'ligne') : '');
    root.innerHTML = `<div class="tend"><div class="tiles">
      ${total ? `<div class="surf tile padded thero"><h2>Coups trouvés du premier coup</h2><span class="tn">${good} sur ${total}</span></div>` : ''}
      <div class="surf tile t2 padded"><h2>Lignes apprises</h2><span class="tn">${done}</span><small>sur ${all}</small></div>
      <div class="surf tile t2 padded"><h2>À revoir</h2><span class="tn">${left}</span><small>${left > 1 ? 'lignes' : 'ligne'}</small></div>
    </div></div><div class="tendact">${left ? `<a class="btn" href="${back}">Terminer</a><a class="btn pri" data-again href="${location.hash}">Continuer</a>` : on ? `<a class="btn" href="${back}">Terminer</a><a class="btn pri" href="${on.href}">${on.label}</a>` : `<a class="btn pri" href="${back}">Terminer</a>`}</div>`;
  }
  const onClick = (e: Event) => {
    // « Continuer » la révision : la même adresse, donc on relance la page à la main
    if ((e.target as HTMLElement).closest('a[data-again]')) { e.preventDefault(); window.dispatchEvent(new HashChangeEvent('hashchange')); return; }
    const b = (e.target as HTMLElement).closest('button'); if (!b) return;
    if (b.id === 'bHint') hint(); else if (b.id === 'bShow') reveal();
    else if (b.id === 'bSeg' && phase === 'done') { phase = 'auto'; goNext(); } else if (b.id === 'bRedo' && phase === 'done') { phase = 'auto'; startRun(true); } else if (b.id === 'bIf' && phase === 'done') nextIf(); else if (b.id === 'bSkip' && phase === 'done') { iq = ifs.length; ifs = []; steps(); endRun(); } else if (b.id === 'bPlan' && phase === 'done') void playPlan(); else if (b.id === 'bMem' && phase === 'done') { phase = 'auto'; startRun(true); } };
  root.addEventListener('click', onClick);
  const onKey = (e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === 'ArrowRight') && phase === 'done') { const b = root.querySelector<HTMLElement>('#bPlan,#bMem,#bRedo,#bIf,#bSeg.pri,#actions a.pri'); if (b) { e.preventDefault(); b.click(); } } };
  window.addEventListener('keydown', onKey);
  startRun();
  return () => { alive = false; XS.destroy(); for (const t of timers) clearTimeout(t); root.removeEventListener('click', onClick); window.removeEventListener('keydown', onKey); };
}

/* ---------- voir une ligne : la feuilleter coup par coup, avec ce que le coach en dit ---------- */

/**
 * La visionneuse d'une ligne : le plateau, deux flèches pour avancer et reculer (ou les touches ← →), et sous chaque coup
 * sa note du cours. Rien n'est noté ; le bouton jaune lance la ligne dans l'entraînement. `back` : où revenir après.
 */
export function viewLine(root: HTMLElement, lineId: string, back: string, start = 0): () => void {
  const { br, bloc, sys } = BR[lineId], side = bloc.side, n = br.moves.length;
  root.innerHTML = `<div class="trainer cours tsess"><div class="tboard">${evalBar('w')}<div id="board"></div><div class="stepper" id="stepper"></div></div>
    <div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div class="actions tduo" id="actions">
      <span class="vnav"><button class="btn" id="bPrev" aria-label="Coup précédent">${icon('back')}</button><button class="btn" id="bFwd" aria-label="Coup suivant">${icon('chev')}</button></span>
      <a class="btn pri" href="#/seance?l=${lineId}&r=${encodeURIComponent(back)}">Jouer la ligne</a></div></div><div id="xp" hidden></div></div></div>`;
  coachUnderBoard($('.tsess', root), $('#coach', root));
  const coach = $('#coach', root), stepper = $('#stepper', root), board = new Board($('#board', root), { movable: () => XS.active()?.movable() ?? null, onMove: m => XS.active()?.onMove(m) });   // on regarde ; on ne joue que dans l'explorateur
  let k = Math.max(0, Math.min(n, start));   // nombre de demi-coups joués sur le plateau
  lineNav(lineId, famOf(sys.id).ids, id => `#/l/${id}?r=${encodeURIComponent(back)}`);
  // l'évaluation après chaque demi-coup, et ses fautes : la même barre et les mêmes signes que dans l'entraînement
  const ids = openingLines([sys.id]).find(l => l.line === lineId)?.ids ?? [], w0 = side === 'w' ? 0 : 1;
  const evalK = (h: number) => (!h ? (side === 'w' ? 25 : -25) : (h - 1) % 2 === w0 ? evalAt(ids[(h - 1 - w0) / 2], 1) : evalAt(ids[(h - w0) / 2], 0));
  const slipK = (h: number) => (h && (h - 1) % 2 !== w0 && ids[(h - w0) / 2] ? slipBetween(ids[(h - w0) / 2 - 1], ids[(h - w0) / 2]) : undefined);
  const show = (animate: boolean) => { const g = new Chess(); let last: Move | null = null; for (let i = 0; i < k; i++) last = tryMove(g, uciToObj(br.moves[i].uci));
    board.set(g, side, last, animate); setEval(root, evalK(k), side);
    const s = slipK(k); if (s && last) board.mark({ sq: last.to, text: SLIP[s.k][1], cls: s.k, label: SLIP[s.k][0].replace(/^une /, '') });
    const mine = k && (k - 1) % 2 === w0 ? ideaAt(ids[(k - 1 - w0) / 2] ?? '') : '', note = mine || (k ? br.notes?.[k - 1] : undefined), num = k ? numbered(k - 1, br.moves[k - 1].san) : '';
    coach.innerHTML = coachSay(k ? 'talk' : 'idle', k ? `<p class="lead">${esc(num)}${s ? ` ${slipSign(s.k)}` : ''}</p>${s ? `<p class="why">${SLIP[s.k][0][0].toUpperCase() + SLIP[s.k][0].slice(1)} : tu passes de ${pawns(s.from)} à ${pawns(s.to)}.</p>` : ''}${note ? `<p class="why">${rich(mine || note.replace(/^\d*[.…]*\s*\S+(\s*[!?]+)?\s*:\s*/, ''))}</p>` : ''}` : `<p class="lead">${esc(lineTitle(br.titre))}</p><p class="why">${esc(br.intro ?? `${Math.ceil(n / 2)} coups. Avance avec la flèche.`)}</p>`);
    stepper.innerHTML = br.moves.map((_, i) => `<i class="${i < k ? 'ok' : i === k ? 'cur' : ''}"></i>`).join('');
    $<HTMLButtonElement>('#bPrev', root).disabled = k === 0; $<HTMLButtonElement>('#bFwd', root).disabled = k === n; };
  const go = (d: number) => { const to = Math.max(0, Math.min(n, k + d)); if (to === k) return; k = to; show(d > 0); };
  const onClick = (e: Event) => { const b = (e.target as HTMLElement).closest('button'); if (b?.id === 'bPrev') go(-1); else if (b?.id === 'bFwd') go(1); };
  const onKey = (e: KeyboardEvent) => { if (XS.active()) return; if (e.key === 'ArrowRight') { e.preventDefault(); go(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); } };   // dans l'explorateur, les flèches sont à lui
  // l'explorateur, au coup où l'on est : la suite de la ligne, l'avis du moteur, tes propres coups
  const XS = explorerSlot(board, () => $('.tmain', root), () => $('#xp', root), () => ({ fen: new Chess().fen(), orient: side, lines: [{ label: 'La ligne du cours', sans: br.moves.map(m => m.san) }], start: k }), () => show(false));
  root.addEventListener('click', onClick); window.addEventListener('keydown', onKey); show(false); XS.available(true);
  return () => { XS.destroy(); root.removeEventListener('click', onClick); window.removeEventListener('keydown', onKey); };
}
