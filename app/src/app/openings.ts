/**
 * L'onglet Ouvertures, version « diagnostic d'abord » (maquette du prototype, 25 nov. 2026) :
 * - la liste : tes ouvertures par couleur et premier coup adverse, les plus jouées d'abord, un seul chiffre (ton score) ;
 * - la page d'une ouverture : ton score, où se jouent tes défaites, tes variantes, tes parties, puis de quoi travailler.
 * Un score n'est coloré que s'il s'écarte nettement de 50 % ; sous 15 parties, il reste gris (trop peu pour juger).
 */
import { registerFamilies, trunkDock, trunkRow, trunkTiles } from './trunk';
import { Chess, tryMove, uciToObj } from '../core/chess';
import { refBranch } from '../core/drill';
import { keyMoment, myWp } from '../core/stats';
import { PHASE_LABEL, type Phase } from '../core/phase';
import { variantTitle } from '../core/names';
import type { Bloc, Game, System } from '../core/types';
import { miniBoard } from '../ui/board';
import { $, esc, icon, plural } from '../ui/dom';
import { BR, REP, store } from './store';
import { lossPhase } from './course';
import { arenaUrl } from './arena';
import { bindPath, courseBoard, courseDock, pathBlock, setCurrentCourse, shortName, unitFor } from './path';
import { lineUrl } from './session';
import { gameUrl } from './games';
import { passed } from '../core/path';

const MIN_N = 15;
const pts = (gs: Game[]) => gs.reduce((a, g) => a + (g.res === 'W' ? 1 : g.res === 'D' ? .5 : 0), 0);
const scoreOf = (gs: Game[]) => (gs.length ? Math.round(100 * pts(gs) / gs.length) : null);
/** Nettement au-dessus ou en dessous de 50 % : l'intervalle à 90 % ne contient pas 50 %. */
function verdict(p: number | null, n: number): 'good' | 'bad' | 'mid' | 'few' {
  if (p == null || n < MIN_N) return 'few';
  const half = 164.5 * Math.sqrt(.25 / n);
  return p - 50 > half ? 'good' : 50 - p > half ? 'bad' : 'mid';
}
const bar = (p: number | null, v: string) => `<span class="obar ${v}" aria-hidden="true"><i style="--w:${p ?? 0}%"></i></span>`;
const pct = (p: number | null, v: string) => `<span class="opct ${v}">${p == null ? '–' : p + ' %'}</span>`;

/** Les parties de chaque cours (une partie appartient au cours de la ligne qu'elle a suivie le plus longtemps). */
function gamesBySys(): Map<string, Game[]> {
  const m = new Map<string, Game[]>();
  for (const g of store.games) { const id = refBranch(g, BR); if (!id) continue; const s = BR[id].sys.id; (m.get(s) ?? m.set(s, []).get(s)!).push(g); }
  for (const l of m.values()) l.sort((a, b) => b.t - a.t);
  return m;
}
/** Une ouverture = une famille de cours : « Sveshnikov : ligne principale » et « Sveshnikov : quand il prend en c6 » n'en font qu'une. */
/** Le nom de l'ouverture : la partie avant « : », sauf quand elle ne dit rien (« Les autres : Fermée, Grand Prix… »). */
export const famTitle = (t: string) => { const [a, ...r] = t.split(' : '); return shortName(r.length && /^les autres$/i.test(a.trim()) ? r.join(' : ') : a); };
const famName = (s: System) => famTitle(s.titre);
/** Les cours d'une même ouverture (« Sveshnikov : ligne principale », « … quand il prend en c6 »). */
export const familySystems = (sysId: string): System[] => familyOf(sysId)?.list ?? [];
const partName = (s: System) => { const t = s.titre.split(' : '); return t.length > 1 ? t.slice(1).join(' : ') : 'le cours'; };
function familyOf(sysId: string): { b: Bloc; list: System[] } | null {
  for (const b of REP.blocs) { const s = b.systemes.find(x => x.id === sysId); if (s) return { b, list: b.systemes.filter(x => famName(x) === famName(s) && (x.statut !== 'alternatif' || x.id === s.id)) }; }
  return null;
}
const groupName = (b: Bloc) => `${b.side === 'w' ? 'Avec les Blancs' : 'Avec les Noirs'}, ${b.titre.charAt(0).toLowerCase()}${b.titre.slice(1)}`;
export const openingUrl = (sysId: string) => `#/o/${sysId}`;

/* ---------- la liste ---------- */
/**
 * Les gestes du sommaire : toucher une pastille mène au groupe ; en défilant, la pastille du groupe qu'on lit s'allume et se recentre.
 * L'écoute du défilement se retire d'elle-même quand la liste n'est plus à l'écran.
 */
function bindJump(root: HTMLElement) {
  const bar = root.querySelector<HTMLElement>('.ojump'); if (!bar) return;
  const btns = [...bar.querySelectorAll<HTMLButtonElement>('button')], secs = btns.map(b => root.querySelector<HTMLElement>(`#og-${b.dataset.g}`));
  let cur = 0, tick = false;
  const set = (i: number) => { if (i === cur) return; cur = i; btns.forEach((b, k) => b.classList.toggle('on', k === i));
    bar.scrollTo({ left: btns[i].offsetLeft - (bar.clientWidth - btns[i].offsetWidth) / 2, behavior: 'smooth' }); };
  btns.forEach((b, i) => b.addEventListener('click', () => { secs[i]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); set(i); }));
  const onScroll = () => { if (!bar.isConnected) return removeEventListener('scroll', onScroll); if (tick) return; tick = true;
    requestAnimationFrame(() => { tick = false; const y = bar.getBoundingClientRect().bottom + 28; let i = 0; secs.forEach((s, k) => { if (s && s.getBoundingClientRect().top <= y) i = k; });
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) i = Math.max(i, secs.length - 1); set(i); }); };
  addEventListener('scroll', onScroll, { passive: true });
}
export function viewOpeningList(root: HTMLElement) {
  const by = gamesBySys(), unseen: { b: Bloc; s: System }[] = [];
  const groups = REP.blocs.filter(b => b.id !== 'plans').map(b => {
    const fams = new Map<string, { s: System; gs: Game[] }>();
    for (const s of b.systemes) { const gs = by.get(s.id) ?? []; if (!gs.length && s.statut === 'alternatif') continue;
      const f = fams.get(famName(s)); if (f) f.gs = [...f.gs, ...gs]; else fams.set(famName(s), { s, gs: [...gs] }); }
    const rows = [...fams.values()];
    for (const x of rows) if (!x.gs.length) unseen.push({ b, s: x.s });
    const played = rows.filter(x => x.gs.length).sort((a, c) => c.gs.length - a.gs.length);
    return { b, played, all: played.flatMap(x => x.gs) };
  }).filter(g => g.played.length).sort((a, c) => (a.b.side === c.b.side ? c.all.length - a.all.length : a.b.side === 'w' ? -1 : 1));
  /** Une ouverture qui a plusieurs cours les nomme dans la liste : on sait qu'ils existent avant d'ouvrir la page. */
  const courses = (s: System) => { const l = familyOf(s.id)?.list ?? []; return l.length > 1 ? ` · ${l.length} cours : ${l.map(x => esc(partName(x))).join(', ')}` : ''; };
  // chaque ouverture : ce que tu sais de son tronc (la barre et « x sur y positions »), et ton score en partie
  const fam = (s: System) => (familyOf(s.id)?.list ?? [s]).map(x => x.id);
  const row = (b: Bloc, s: System, gs: Game[]) => { const p = scoreOf(gs), v = verdict(p, gs.length), t = trunkRow(fam(s));
    // toute la ligne ouvre les positions ; le bouton à droite lance la séance de cette ouverture
    if (!t) return `<a class="orow" href="#/o/${s.id}">${courseBoard(unitFor(b, s))}<span class="ot"><b>${esc(famName(s))}</b>${bar(p, v)}<small>${plural(gs.length, 'partie')}</small></span>${pct(p, v)}</a>`;
    return `<div class="orow osplit"><a class="olink" href="#/o/${s.id}">${courseBoard(unitFor(b, s))}<span class="ot"><b>${esc(famName(s))}</b><span class="obar" aria-hidden="true"><i style="--w:${t.w}%"></i></span><small>${t.text.replace(/ positions?$/, ' sues')} · ${p} % en ${plural(gs.length, 'partie')}</small></span></a>${play(`o=${s.id}`, `Séance sur ${famName(s)}`)}</div>`; };
  const play = (scope: string, label: string) => `<a class="oplay" href="#/seance?${scope}&r=%23%2Frep" aria-label="${esc(label)}">${icon('play')}</a>`;
  // le sommaire : une pastille par groupe, qui reste en haut pendant qu'on défile et mène droit au groupe (tout reste visible, rien n'est replié)
  const short = (b: Bloc) => { const t = b.titre.replace(/^contre\s+/i, ''); return /^les autres/i.test(t) ? 'Autres coups' : t; };
  const jump = groups.length > 1 ? `<nav class="ojump" aria-label="Aller à un groupe">${groups.map((g, i) => `<button type="button" data-g="${g.b.id}"${i ? '' : ' class="on"'}><i class="${g.b.side}" aria-hidden="true"></i><span class="sr">${g.b.side === 'w' ? 'Avec les Blancs, ' : 'Avec les Noirs, '}</span>${esc(short(g.b))}</button>`).join('')}</nav>` : '';
  root.innerHTML = `${jump}${trunkTiles()}<div class="ol">${groups.map(g => { const p = scoreOf(g.all), v = verdict(p, g.all.length);
      return `<section id="og-${g.b.id}"><h2 class="oh"><span>${esc(groupName(g.b))}</span><span class="ohr"><span class="opct ${v}">${p} %</span>${g.b.systemes.some(x => trunkRow([x.id])) ? play(`g=${g.b.id}`, `Séance sur ${groupName(g.b)}`) : ''}</span></h2><div class="surf ocard">${g.played.map(x => row(g.b, x.s, x.gs)).join('')}</div></section>`; }).join('')}
    ${unseen.length ? `<details class="ounseen"><summary>Pas encore jouées <span>${unseen.length}</span></summary><div class="surf ocard">${unseen.map(x => `<a class="orow" href="#/o/${x.s.id}">${courseBoard(unitFor(x.b, x.s))}<span class="ot"><b>${esc(famName(x.s))}</b><small>${x.b.side === 'w' ? 'Blancs' : 'Noirs'} · ${esc(x.b.titre.toLowerCase())}</small></span>${icon('chev', 'chev')}</a>`).join('')}</div></details>` : ''}
    <p class="onote">Vert ou rouge : nettement au-dessus ou en dessous de 50 %. Gris : moins de ${MIN_N} parties, trop peu pour juger.</p></div>${trunkDock()}`;
  bindJump(root);
}

/* ---------- la page d'une ouverture ---------- */
function spark(g: Game, w = 84, h = 28): string {
  const v = myWp(g); if (!v || v.length < 3) return `<span class="ospark" style="width:${w}px"></span>`;
  const n = v.length - 1, P = (i: number) => `${(i * w / n).toFixed(1)},${(h - v[i] * h / 100).toFixed(1)}`;
  const k = keyMoment(g), dot = k ? `<circle cx="${(k.ply * w / n).toFixed(1)}" cy="${(h - v[k.ply] * h / 100).toFixed(1)}" r="3.2" class="okey"/>` : '';
  return `<svg class="ospark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><line x1="0" y1="${h / 2}" x2="${w}" y2="${h / 2}" class="omid"/><polyline points="${v.map((_, i) => P(i)).join(' ')}"/>${dot}</svg>`;
}
/** La revue d'une partie, ouverte sur son moment clé (le coup qui t'a coûté le plus). */
const keyUrl = (g: Game, back: string) => { const k = keyMoment(g); return gameUrl(g.id, k ? k.ply + 1 : undefined, back); };
const dateFr = (t: number) => new Date(t * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
function ring(p: number, v: string): string {
  const r = 34, c = 2 * Math.PI * r;
  return `<svg class="oring ${v}" width="88" height="88" viewBox="0 0 88 88" aria-hidden="true"><circle cx="44" cy="44" r="${r}" class="otrack"/><circle cx="44" cy="44" r="${r}" class="ofill" style="--c:${c.toFixed(1)};--off:${(c * (1 - p / 100)).toFixed(1)}" transform="rotate(-90 44 44)"/></svg>`;
}
/** Position au bout d'une variante, pour sa miniature. */
function endBoard(id: string): string {
  const { br, bloc } = BR[id], g = new Chess(); for (const m of br.moves) if (!tryMove(g, uciToObj(m.uci))) break;
  return miniBoard(g, bloc.side).replace('class="mini"', 'class="mini othumb"');
}

export type OTab = 'chemin' | 'parties';
/**
 * La page d'une ouverture, la seule, en deux vues.
 * - Chemin : le cours (une case par chapitre, nommée par le coup adverse), et en bas le socle « Continuer / Réviser / Jouer » ;
 * - Mes parties (bouton en haut à droite) : ton score, où se jouent tes défaites, et tes parties ouvertes sur leur moment clé ;
 * Une ouverture faite de plusieurs cours (Sveshnikov) les propose en haut du chemin.
 */
export function viewOpeningPage(root: HTMLElement, sysId: string, tab: OTab = 'chemin'): (() => void) | void {
  const fam = familyOf(sysId);
  if (!fam) { location.replace('#/rep'); return; }
  const { b, list } = fam, sys = list.find(x => x.id === sysId) ?? list[0], byS = gamesBySys(), games = list.flatMap(x => byS.get(x.id) ?? []).sort((x, y) => y.t - x.t);
  const n = games.length, p = scoreOf(games), v = verdict(p, n), here = openingUrl(sys.id);
  setCurrentCourse(sys.id);
  // le score en partie ne se lit que dans « Mes parties » ; la page du cours commence par le chemin
  const head = `<p class="oline">${p == null ? '' : `<b class="${v}">${p} %</b>`}<span>${n ? `des points sur ${plural(n, 'partie')}` : 'Pas encore de partie'} · ${b.side === 'w' ? 'Blancs' : 'Noirs'}</span></p>`;
  const wrap = (html: string) => { root.innerHTML = `<div class="opage">${head}${html}</div>`; };

  if (tab === 'parties') {
    if (!n) { wrap('<p class="oempty">Pas encore de partie dans cette ouverture.</p>'); return; }
    const lost = games.filter(g => g.res === 'L'), ph: Record<Phase, Game[]> = { ouv: [], mil: [], fin: [] };
    for (const g of lost) { const k = lossPhase(g); if (k) ph[k].push(g); }
    const nPh = ph.ouv.length + ph.mil.length + ph.fin.length, PHS: Phase[] = ['ouv', 'mil', 'fin'];
    const phOf = new Map<string, Phase>(); for (const k of PHS) for (const g of ph[k]) phOf.set(g.id, k);
    const grow = (g: Game) => { const k = keyMoment(g);
      return `<a class="orow" href="${keyUrl(g, here + '?v=parties')}">${spark(g)}<span class="ot"><b>${esc(g.opp)}</b><small>${dateFr(g.t)}${k ? ` · ${Math.floor(k.ply / 2) + 1}${k.ply % 2 ? '…' : '.'}${esc(k.san)}, ${k.before} → ${k.after} %` : ''}</small></span><i class="ores ${g.res}"></i></a>`; };
    const ids = new Set(games.map(g => g.id)), faults = store.faults.filter(f => ids.has(f.game)).length;
    wrap(`<div class="op">${nPh ? `<h2 class="oh">Tes ${plural(nPh, 'défaite')}, par phase</h2>
      <div class="ophases" id="ophases">${PHS.filter(k => ph[k].length).map(k => `<button type="button" data-ph="${k}" class="${k}" style="flex-grow:${ph[k].length}" aria-label="${PHASE_LABEL[k]} : ${plural(ph[k].length, 'défaite')}">${ph[k].length}</button>`).join('')}</div>
      <div class="olegend">${PHS.map(k => `<span><i class="${k}"></i>${PHASE_LABEL[k].replace(' de partie', '')} ${ph[k].length}</span>`).join('')}</div>` : ''}
      <div class="odots" id="odots">${games.map(g => `<a href="${keyUrl(g, here + '?v=parties')}" class="${g.res}" data-ph="${phOf.get(g.id) ?? ''}" aria-label="${esc(g.opp)}, ${dateFr(g.t)}"></a>`).join('')}</div>
      <div class="olegend"><span><i class="W"></i>gagnée</span><span><i class="L"></i>perdue</span><span><i class="D"></i>nulle</span></div>
      <div id="glist" class="surf ocard">${games.slice(0, 5).map(grow).join('')}</div>
      ${faults ? `<a class="btn block ofaults" href="#/wood?o=${list.map(x => x.id).join(',')}&r=${encodeURIComponent(here + '?v=parties')}">Rejouer mes ${plural(faults, 'faute')} ici</a>` : ''}</div>`);
    const P = root.querySelector<HTMLElement>('#ophases'), D = $('#odots', root), L = $('#glist', root);
    P?.addEventListener('click', e => { const bt = (e.target as HTMLElement).closest<HTMLElement>('[data-ph]'); if (!bt) return;
      const on = bt.classList.contains('on'); P.querySelectorAll('button').forEach(x => x.classList.remove('on')); P.classList.toggle('pick', !on); D.classList.toggle('pick', !on);
      if (on) { D.querySelectorAll('a').forEach(a => a.classList.remove('off')); L.innerHTML = games.slice(0, 5).map(grow).join(''); return; }
      bt.classList.add('on'); const k = bt.dataset.ph as Phase;
      D.querySelectorAll<HTMLElement>('a').forEach(a => a.classList.toggle('off', a.dataset.ph !== k));
      L.innerHTML = ph[k].slice(0, 6).map(grow).join(''); });
    return;
  }
  // le chemin : quand l'ouverture a plusieurs cours, on choisit lequel juste au-dessus
  const u = unitFor(b, sys);
  const pills = list.length > 1 ? `<nav class="opills" aria-label="Les cours de cette ouverture">${list.map(x => `<a href="${openingUrl(x.id)}" class="${x.id === sys.id ? 'on' : ''}" ${x.id === sys.id ? 'aria-current="page"' : ''}>${esc(partName(x).charAt(0).toUpperCase() + partName(x).slice(1))}</a>`).join('')}</nav>` : '';
  root.innerHTML = `<div class="opage">${pills}${pathBlock(u)}${courseDock(u, arenaUrl(sys.id))}</div>`;
  const hr = document.getElementById('hright'); if (hr) hr.innerHTML = `<a class="hlink" href="${here}?v=parties">Mes parties${n ? ` <span class="cn">${n}</span>` : ''}</a>`;
  bindPath(root, u);
}
/** Le cours s'ouvre comme « cours en cours » : c'est lui que montre la page du cours. */
function bindCourse(root: HTMLElement) { root.querySelectorAll<HTMLElement>('[data-course]').forEach(a => a.addEventListener('click', () => setCurrentCourse(a.dataset.course!))); }

/** Toutes les ouvertures (familles de cours), pour que la séance du jour en choisisse une. */
registerFamilies(() => { const seen = new Set<string>(), out: { name: string; ids: string[] }[] = [];
  for (const b of REP.blocs) for (const s of b.systemes) { const l = familyOf(s.id)?.list ?? [s]; if (seen.has(l[0].id)) continue; seen.add(l[0].id); out.push({ name: famName(l[0]), ids: l.map(x => x.id) }); }
  return out; });
