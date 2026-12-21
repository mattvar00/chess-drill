/** Le débrief de ta dernière journée : une carte pour la journée, puis une carte par partie, sur son moment. */
import { buildFault, replay } from '../core/analysis';
import { dayFacts, dayWords, lostEarly, momentOf, playDays, range, WON, type Moment } from '../core/debrief';
import { commentMove, ecoName, reviewGame } from '../core/review';
import type { Game } from '../core/types';
import { Chess } from '../core/chess';
import { arrowsSvg, miniFen } from '../ui/board';
import { esc, icon } from '../ui/dom';
import { fullGame } from './api';
import { gameUrl } from './games';
import { DEBRIEF, failed, waiting } from './quick';
import { store } from './store';

const RES: Record<string, string> = { W: 'Victoire', D: 'Nulle', L: 'Défaite' };
const num = (i: number) => `${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'}`;
/** Pourquoi la partie a tourné, en quelques mots (d'après core/analysis.ts, faultTheme). */
const WHY: Record<string, string> = { 'Pièce en prise oubliée': 'Une pièce en prise oubliée', 'Pièce déposée en prise': 'Une pièce posée en prise', 'Pièce mise en prise': 'Une pièce laissée en prise',
  'Pièce à prendre': 'Une pièce à prendre, pas vue', 'Capture gagnante ratée': 'Une prise gagnante, pas vue', 'Échec gagnant raté': 'Un échec gagnant, pas vu', 'Échec adverse ignoré': 'Un échec adverse, pas vu',
  'Pion perdu': 'Un pion donné', 'Menace ignorée': 'Une menace, pas vue', 'Mat adverse ignoré': 'Un mat, pas vu', 'Mat raté': 'Un mat à jouer, pas vu', 'Tactique ratée': 'Une tactique, pas vue', 'Mauvaise reprise': 'La mauvaise reprise' };
export const playedDays = () => playDays(store.games, store.state.ignored);
const when = (t: number) => { const d = new Date(t * 1000), a = new Date(d), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); const k = Math.round((b.getTime() - a.getTime()) / 864e5);
  return k <= 0 ? "Aujourd'hui" : k === 1 ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()); };

/** La faute déjà enregistrée pour ce coup : elle suffit à l'expliquer quand les évaluations de la partie ne sont pas sur l'appareil. */
const faultAt = (g: Game, ply: number) => store.faults.find(f => f.id === `${g.id}:${ply}`);
/** Le petit échiquier d'un moment : la position avant le coup, le coup joué en rouge, le bon coup en vert. */
function momentBoard(g: Game, m: Moment, fen: string): string {
  const c = new Chess(fen), p = c.move(g.sans[m.ply]), b = g.ev?.[m.ply]?.b ?? faultAt(g, m.ply)?.best.uci, played = p.from + p.to + (p.promotion ?? '');
  return `<span class="mwrap">${miniFen(fen, g.color)}${arrowsSvg(g.color, [{ from: p.from, to: p.to, cls: 'bad' }, ...(b && b !== played ? [{ from: b.slice(0, 2), to: b.slice(2, 4), cls: 'best' }] : [])])}</span>`;
}
/** Le titre : la cause de la bascule pour une partie non gagnée, la façon de gagner sinon. */
function why(g: Game, m: Moment | null, fens: string[], moves: ReturnType<typeof replay>['moves']): string {
  const r = range(g)!;
  if (g.res === 'W') return r[1] <= 100 - WON ? 'Revenu de loin' : (g.st?.acc ?? 0) >= 90 && r[1] >= 40 ? 'Partie maîtrisée' : 'Son erreur, bien exploitée';
  if (!m) return g.rr === 'timeout' ? 'Perdue au temps' : 'Aucune grosse erreur';
  if (lostEarly(g) && m.ply < 24) return "Compromise dès l'ouverture";
  if (!g.ev) return WHY[faultAt(g, m.ply)?.theme ?? ''] ?? 'Le coup qui a tout changé';
  const raw = (x: NonNullable<Game['ev']>[number]) => ({ cp: x.c, mate: x.m, best: x.b, pv: x.p?.length ? x.p : [x.b].filter((u): u is string => !!u) });
  const f = buildFault(g, m.ply, fens[m.ply], moves[m.ply], raw(g.ev[m.ply]), raw(g.ev[m.ply + 1]), m.before, m.after, moves[m.ply - 1]);
  return (f && WHY[f.theme]) || 'Le coup qui a tout changé';
}
function gameCard(g: Game, back: string): string {
  const op = ecoName(g.eco), kick = `<p class="fkick"><span class="res res-${g.res}">${RES[g.res]}</span><span class="dbo">${esc(g.opp)} <span class="dim">${g.oppElo || ''}</span></span>${g.st?.acc != null ? `<span class="dba" title="Ta précision">${g.st.acc} %</span>` : ''}</p>`;
  const { fens, moves } = replay(g.sans);
  if (!g.st) return `${kick}<div class="fboard"><span class="mwrap off">${miniFen(fens[Math.min(20, fens.length - 1)], g.color)}</span></div><div class="ftext"><h2>${failed.engine ? 'Pas encore analysée' : 'Analyse en cours'}</h2><p>${failed.engine ? "Le moteur ne démarre pas sur cet appareil. L'analyse de la nuit s'en chargera." : `${esc(op)}. Le moteur lit la partie.`}</p></div>`;
  const m = momentOf(g), url = gameUrl(g.id, m ? m.ply + 1 : undefined, back);
  const A = m && g.ev ? reviewGame({ ...g, ev: g.ev }) : null, r = A && m ? A.R[m.ply] : null;
  const say = r && A ? commentMove({ color: g.color, ev: g.ev! }, A, r, true).replace(/ ?Joué en \d+ s\.$/, '').replace(m!.mine ? /^$/ : / Il fallait .*$/, '') : m?.mine && faultAt(g, m.ply) ? `Il fallait ${faultAt(g, m.ply)!.best.san}.` : '';
  const top = range(g)![0], was = g.res !== 'W' && top >= WON && (!m || m.before < WON) ? `Tu as été à ${Math.round(top)} %. ` : '';
  const secs = m?.mine && m.secs != null ? `, en ${Math.round(m.secs)} s` : '';
  return `${kick}<div class="fboard">${m ? momentBoard(g, m, fens[m.ply]) : `<span class="mwrap">${miniFen(fens[fens.length - 1], g.color)}</span>`}</div>
    <div class="ftext dbt"><h2>${why(g, m, fens, moves)}</h2>
      ${m ? `<p class="dbm"><span>${m.mine ? '' : 'Son coup '}<b>${num(m.ply)}${esc(g.sans[m.ply])}</b>${secs}</span><span class="chg">${m.before} %${icon('arrow')}<b class="${m.after < m.before ? 'down' : 'up'}">${m.after} %</b></span></p>` : `<p>${esc(op)}</p>`}
      ${was || say ? `<p class="dbs">${was}${esc(say)}</p>` : ''}</div>
    <a class="btn block" href="${url}">Revoir la partie</a>`;
}
/** La page d'accueil : une journée de parties. Les chiffres, ce qu'ils disent, chaque partie à toucher, puis quoi faire ensuite (`next`). */
export function dayPage(root: HTMLElement, j: number, next: string, tools: string): void {
  const days = playedDays(); j = Math.max(0, Math.min(days.length - 1, j)); const day = days[j];
  const f = dayFacts(day, store.games), left = j ? 0 : waiting().length, words = f.ready ? dayWords(f) : [], q = j ? `j=${j}&` : '';
  const nav = (k: number, ic: string, label: string, on: boolean) => on ? `<a class="hicon${ic === 'back' ? '' : ' nx'}" href="#/${k ? `?j=${k}` : ''}" aria-label="${label}">${icon(ic)}</a>` : '';
  const num3 = (n: number, one: string, many: string, c: string) => `<div class="dy-n ${c}"><b>${n}</b><span>${n > 1 ? many : one}</span></div>`;
  root.innerHTML = `<header class="pagehead dy-h"><h1>${when(day[0].t)}</h1><span class="dy-t">${nav(j + 1, 'back', 'Journée précédente', j + 1 < days.length)}${nav(j - 1, 'chev', 'Journée suivante', j > 0)}${tools}</span></header>
    <section class="surf dy">
      <div class="dy-s">${num3(f.w, 'gagnée', 'gagnées', 'w')}${num3(f.d, 'nulle', 'nulles', 'd')}${num3(f.l, 'perdue', 'perdues', 'l')}${f.elo ? `<div class="dy-n e"><b>${f.elo[1] - f.elo[0] > 0 ? '+' : f.elo[1] < f.elo[0] ? '−' : ''}${Math.abs(f.elo[1] - f.elo[0])}</b><span>Elo ${f.elo[1]}</span></div>` : ''}</div>
      ${words.map((w, i) => `<p class="${i ? 'dy-w2' : 'dy-w'}">${w}</p>`).join('')}
      <h2 class="dy-l">Partie par partie<small>${left && !failed.engine ? `analyse ${day.length - left} sur ${day.length}` : 'ta précision'}</small></h2>
      <div class="dbgrid">${day.map(g => `<a class="dbg res-${g.res}" href="#/debrief?${q}g=${encodeURIComponent(g.id)}" aria-label="${RES[g.res]} contre ${esc(g.opp)}${g.st?.acc != null ? `, ${g.st.acc} % de précision` : ', pas encore analysée'}">${g.st?.acc ?? '<i></i>'}</a>`).join('')}</div>
      <a class="btn pri block" href="#/debrief${j ? `?j=${j}` : ''}">Voir les moments clés</a>
    </section>
    ${next}
    <a class="quiet dy-all" href="#/progres?v=parties">Toutes tes parties</a>`;
}

/** Les cartes d'une journée, une par partie : on glisse de l'une à l'autre. */
export function viewDebrief(root: HTMLElement, j = 0, at: string | null = null, onCount?: (i: number, n: number) => void): () => void {
  const html = new Map<string, string>(); let day: Game[] = [], first = true, gone = false;
  const feed = () => root.querySelector<HTMLElement>('#feed'), dayUrl = () => `#/debrief?${j ? `j=${j}&` : ''}g=`;
  const paint = () => {
    const next = playedDays()[j] ?? [], same = !first && next.length === day.length && next.every((g, i) => g.id === day[i].id); day = next;
    if (!day.length) { root.innerHTML = '<section class="empty"><p>Tes parties apparaîtront ici juste après les avoir jouées.</p></section>'; return; }
    if (!same) { const keep = first ? at : day[Math.round((feed()?.scrollTop ?? 0) / Math.max(1, feed()?.clientHeight ?? 1))]?.id;
      root.innerHTML = `<div class="feed dbf" id="feed">${day.map(g => `<section class="fcard" data-k="${esc(g.id)}"></section>`).join('')}</div>`; html.clear();
      day.forEach((g, i) => put(g, i)); const k = day.findIndex(g => g.id === keep); if (k > 0) feed()!.children[k].scrollIntoView({ block: 'start' });
      const count = () => onCount?.(Math.min(day.length, Math.round(feed()!.scrollTop / Math.max(1, feed()!.clientHeight)) + 1), day.length); feed()!.addEventListener('scroll', count, { passive: true }); count(); first = false; return; }
    // seules les cartes qui ont changé sont redessinées : on peut lire pendant que l'analyse avance
    day.forEach((g, i) => put(g, i));
  };
  const put = (g: Game, i: number) => { const h = gameCard(g, dayUrl() + encodeURIComponent(g.id)); if (html.get(g.id) === h) return; html.set(g.id, h); feed()!.children[i].innerHTML = h; };
  window.addEventListener(DEBRIEF, paint); paint();
  // parties analysées la nuit : leurs évaluations se chargent une à une, pour l'explication complète
  void (async () => { for (const g of day) { if (gone) return; if (g.st && !g.ev?.length) { try { if ((await fullGame(g.id))?.ev?.length && !gone) paint(); } catch { return; } } } })();
  return () => { gone = true; window.removeEventListener(DEBRIEF, paint); };
}
