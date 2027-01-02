/** Maquette des flèches et de l'animation de « Montre-moi » : le vrai échiquier, la vraie bulle, trois vraies erreurs. Pas dans l'app. */
import '@fontsource-variable/onest';
import '../src/styles.css';
import { Chess, tryMove, type Move } from '../src/core/chess';
import { punish, type Step } from '../src/core/relecture';
import type { Color } from '../src/core/types';
import { Board, LENT } from '../src/ui/board';
import { coachUnderBoard, nemesisSay } from '../src/ui/coach';
import { $, esc } from '../src/ui/dom';
import { dit, MOT, phrases, reprises } from '../src/ui/faute';
import type { Genre, Idee } from '../src/ui/fleche';
import { move, sceau } from '../src/ui/notation';
import { montrer, type Style } from './styles';

interface Cas { nom: string; fen: string; coup: string; no: string; wb: number; wa: number; pv: string; ko: string[]; tried: string[] }
const CAS: Record<Genre, Cas> = {
  prise: { nom: 'Ton fou e7', fen: 'r3kb1r/7p/p3b1p1/1pp1NpB1/4n1P1/5B2/PP3P1P/R2R2K1 b kq - 1 19', coup: 'Be7', no: '19…', wb: 52, wa: 34, pv: 'gxf5 Nxg5 Bc6+', ko: ['Il répond gxf5.', 'Tu reprends avec ton pion ? Bh5+ chasse ton roi, qui ne pourra plus roquer.', 'Avec ton fou ? Bxe7 suit, et tu perds la qualité.'], tried: ['gxf5', 'Bxf5'] },
  attaque: { nom: 'Ton pion f3', fen: '3r2k1/p4ppp/4p3/1p1r4/1P2n3/4P3/P1qNQPPP/R1BR2K1 w - - 1 24', coup: 'f3', no: '24.', wb: 49, wa: 16, pv: 'Nc3 Qe1 Nxd1', ko: ['Il répond …Nc3 : il attaque à la fois ta dame et ta tour.', 'Au bout de la suite, tu perds une tour.'], tried: [] },
  menace: { nom: 'Ton fou c6', fen: 'r1r3k1/1pqb1ppp/4p3/p2pP3/6R1/5N1P/P1PQ1PP1/2R3K1 b - - 1 18', coup: 'Bc6', no: '18…', wb: 56, wa: 11, pv: 'Qh6', ko: ['Il répond Qh6 : il menace mat en g7.'], tried: [] },
};
const q = new URLSearchParams(location.search), lent = +(q.get('lent') ?? 1), attends = (ms: number) => new Promise<void>(r => setTimeout(r, ms * lent));
if (q.get('mode')) document.documentElement.dataset.mode = q.get('mode')!; if (q.get('plateau')) document.body.dataset.board = q.get('plateau')!; if (q.get('palette')) document.documentElement.dataset.palette = q.get('palette')!;
const ORDRE: Genre[] = ['prise', 'attaque', 'menace']; let quel = (q.get('cas') as Genre) || 'attaque', style = (q.get('style') as Style) || 'regard';

$('#app').innerHTML = `<header class="top" id="top" style="padding-left:20px"><div class="htitle"><b id="title"></b><small id="subtitle"></small></div><div id="styles"></div></header><style>#styles{margin-left:auto;display:flex;gap:2px;padding:3px;border-radius:12px;background:var(--surface);margin-right:14px}#styles button{min-height:38px;padding:0 10px;border:0;border-radius:9px;background:none;color:var(--mute);font:600 13px var(--f-text)}#styles [aria-pressed=true]{background:var(--ink);color:var(--ground)}</style>
<main id="view"><div class="trainer cours"><div class="tboard"><div id="board" class="mine"></div><div class="mstrip bt-s" id="bS"></div></div><div class="tside"><div class="tmain"><div class="coach" id="coach" aria-live="polite"></div><div class="actions" id="actions"></div></div></div></div></main>`;
coachUnderBoard($('.trainer'), $('#coach'));
let un: Board | null = null;

function ouvrir(g: Genre) {
  quel = g; const C = CAS[g], start = new Chess(C.fen), side = start.turn() as Color, lui: Color = side === 'w' ? 'b' : 'w', acts = $('#actions');
  const neuf = $('#board').cloneNode(false) as HTMLElement; $('#board').replaceWith(neuf); un?.destroy(); const board = un = new Board(neuf, { onMove: () => { /* maquette */ }, movable: () => null }); board.pace = LENT;
  const svg = () => neuf.querySelector<SVGSVGElement>('.arrows')!;
  // un calque de plus, sous les pièces : la lumière passe derrière elles
  const fond = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); fond.setAttribute('viewBox', '0 0 800 800'); fond.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  const vider = () => { fond.innerHTML = ''; if (svg()) svg().innerHTML = ''; };
  const dessiner = (I: Idee, c: Chess, anime = true) => { const P = c.board().flat().filter(Boolean).map(p => ({ sq: p!.square as string, code: p!.color + p!.type })), from = P.find(p => p.sq === I.traits[0].from)!; if (!fond.isConnected) neuf.append(fond); return montrer(style, fond, svg(), side, I, P, I.genre === 'menace' || !P.some(p => p.sq === I.traits[0].to) ? { sq: I.traits[0].to, code: from.code } : null, anime); };
  $('#title').textContent = C.nom; $('#subtitle').textContent = `Exemple ${ORDRE.indexOf(g) + 1} sur 3`;
  const bad = new Chess(C.fen), faute = tryMove(bad, C.coup)!, refut = bad.fen();
  const say = (mood: 'grin' | 'smirk', lead: string, text: string) => { $('#coach').innerHTML = nemesisSay(mood, `<p class="lead">${lead}</p>${text ? `<p class="why">${text}</p>` : ''}`); };
  const strip = (L: string[]) => { $('#bS').innerHTML = L.map((s, i) => `<span class="mc${i === L.length - 1 ? ' cur' : ''}">${i ? '' : `<span class="n">${C.no}</span>`}${move(s)}</span>`).join(''); $('#bS').scrollLeft = 999; };
  const buttons = (L: [string, string, () => void][]) => { acts.className = 'actions tduo'; acts.innerHTML = L.map(([t, c], i) => `<button class="btn ${c}" data-i="${i}">${t}</button>`).join(''); acts.querySelectorAll('button').forEach((b, i) => b.addEventListener('click', L[i][2])); };
  /** Ce que dit son coup, lu sur l'échiquier : mat au coup suivant, pièces attaquées, sinon la prise. `avant` : son coup n'est pas encore joué, la flèche est son coup et les cadres ce qu'il vise. */
  function lire(fen: string, m: Move, avant: boolean): Idee | null {
    const c = new Chess(fen); tryMove(c, m.san); const mat = passe(c), n = m.piece === 'n';
    const vus = c.board().flat().filter(p => p && p.color === side && (c.attackers(p.square, lui) as string[]).includes(m.to) && (p.type === 'k' || ('qr'.includes(p.type) && m.piece !== 'q') || (!m.captured && 'bn'.includes(p.type) && !c.attackers(p.square, side).length))).map(p => p!.square as string);
    const un = [{ from: m.from, to: m.to, knight: n }];
    if (m.captured) return avant ? { genre: 'prise', traits: un, cadres: [m.to] } : vus.includes(roi(c)) ? { genre: 'attaque', traits: [{ from: m.to, to: roi(c) }], cadres: [roi(c)] } : null;
    if (mat && !c.inCheck()) return { genre: 'menace', traits: avant ? un : [{ from: mat.from, to: mat.to }], cadres: [mat.to] };
    return vus.length ? { genre: 'attaque', traits: avant ? un : vus.map(to => ({ from: m.to, to })), cadres: vus } : null;
  }
  const roi = (c: Chess) => c.board().flat().find(p => p?.type === 'k' && p.color === side)!.square as string;
  /** Si je passe mon tour, a-t-il un mat ? */
  function passe(c: Chess): Move | null { const f = c.fen().split(' '); if (c.inCheck()) return null; f[1] = lui; f[3] = '-'; const d = new Chess(f.join(' ')); return (d.moves({ verbose: true }) as Move[]).find(x => x.san.includes('#')) ?? null; }

  const roads: Step[][] = reprises(C.ko, C.tried).map(r => { const c = new Chess(refut); return r.sans.map((san, k) => { const y = tryMove(c, san.replace('…', ''))!; return { san: y.san, m: y, me: y.color === side, hit: [], text: k > 1 ? `${r.text}.` : '' }; }); });
  const uci = (() => { const c = new Chess(refut); return C.pv.split(' ').map(s => tryMove(c, s)).filter(Boolean).map(m => m!.from + m!.to); })(), P = punish(C.fen, C.coup, uci);
  const suites = roads.length ? roads : [P.steps];

  function erreur(anime = true) {
    vider(); board.set(bad, side, faute, false); const perte = C.wb - C.wa, cls = perte >= 20 ? 'blunder' : 'mistake', sign = perte >= 20 ? '??' : '?'; strip([faute.san]);
    board.mark({ sq: faute.to, text: sign, cls, label: 'Erreur' });
    say('grin', `${sceau(cls, sign)}${esc(faute.san)} ${MOT[sign]}<em>−${perte} %</em>`, `<span class="ft-p">${phrases(C.ko)}</span>`);
    const r = suites[0][0].m, I = lire(refut, r, true); if (I) void attends(anime ? 350 : 0).then(() => dessiner(I, bad, anime));
    buttons([['Montre-moi', '', () => void montre(0, 0)], ['Exemple suivant', 'pri', () => ouvrir(ORDRE[(ORDRE.indexOf(quel) + 1) % 3])]]);
  }
  let occupe = false;
  async function montre(s: number, k: number) {
    if (occupe) return; occupe = true; const S = suites[s], x = S[k], c = new Chess(refut), fin = k === S.length - 1; let y: Move | null = null, avant = refut; for (let i = 0; i <= k; i++) { avant = c.fen(); y = tryMove(c, S[i].san); }
    acts.querySelectorAll('button').forEach(b => { b.disabled = true; });
    // son coup s'annonce d'abord, puis la pièce suit la flèche
    if (!x.me && k) { const I = lire(avant, y!, true); if (I && I.genre === 'prise') { const d = new Chess(avant); await dessiner(I, d); await attends(260); } }
    // la pièce part le long de sa flèche, qui s'efface derrière elle
    vider(); board.set(c, side, y, true); strip([faute.san, ...S.slice(0, k + 1).map(z => z.san)]);
    say(k && !x.me ? 'grin' : 'smirk', esc(dit(x.san, x.me).replace(/^./, z => z.toUpperCase())), esc(x.text));
    await attends(LENT + 60); const I = x.me ? null : lire(avant, y!, false); if (I) { await dessiner(I, c); }
    occupe = false; const autre = fin && suites[s + 1];
    buttons([[fin ? 'Revoir' : 'Revenir', '', () => (fin ? void montre(s, 0) : erreur())], !fin ? ['Coup suivant', 'pri', () => void montre(s, k + 1)] : autre ? ["L'autre reprise", 'pri', () => void montre(s + 1, 0)] : ['Exemple suivant', 'pri', () => ouvrir(ORDRE[(ORDRE.indexOf(quel) + 1) % 3])]]);
  }
  erreur(!q.has('fixe')); choix(); Object.assign(window, { montre, erreur });
}

/** Changer d'idée de style, en haut à droite. */
function choix() { const h = $('#styles'); h.innerHTML = ([['regard', 'Regard'], ['scene', 'Scène'], ['bascule', 'Bascule']] as const).map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${k === style}">${l}</button>`).join(''); h.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { style = b.dataset.s as Style; ouvrir(quel); })); }
ouvrir(quel);
