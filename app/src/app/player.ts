/** La carte joueur, en tête de Progrès : le radar « toi contre tes adversaires ». On touche un axe, il s'explique dessous et ouvre son exercice. */
import { VS_LAST, versusCard, weakest, type Verdict, type Versus, type VsKey } from '../core/versus';
import { quietReply } from '../core/calm';
import { thrown, winLost } from './convert';
import type { Game } from '../core/types';
import { esc } from '../ui/dom';
import { store } from './store';

const WORD: Record<Verdict, string> = { mieux: 'Mieux', plutot: 'Plutôt mieux', pareil: 'Pareil', surveiller: 'À surveiller', moins: 'Moins bien' };
const LONG: Record<Verdict, string> = { mieux: 'Mieux qu\'eux', plutot: 'Plutôt mieux qu\'eux', pareil: 'Comme eux', surveiller: 'À surveiller', moins: 'Moins bien qu\'eux' };
const BACK = 'r=%23%2Fprogres';
const f1 = (v: number) => v.toFixed(1).replace('.', ',') + ' %', pc = (v: number) => `${Math.round(100 * v)} %`;
/** Ce que chaque axe mesure, comment son chiffre s'écrit, et l'exercice qu'il ouvre. */
const AX: Record<VsKey, { what: string; fmt: (v: number) => string; act: string; href: (G: Game[]) => string }> = {
  ouverture: { what: 'Chances perdues par coup, sur les 12 premiers coups', fmt: f1, act: 'À toi de jouer', href: () => `#/atoi?${BACK}` },
  milieu: { what: 'Chances perdues par coup, en milieu de partie', fmt: f1, act: 'À lui de jouer', href: () => `#/calme?${BACK}` },
  finale: { what: 'Chances perdues par coup, en finale', fmt: f1, act: 'Jouer une finale', href: () => '#/finales' },
  conclure: { what: 'Positions gagnantes que tu finis par gagner', fmt: v => pc(1 - v), act: 'Finir une partie gagnante', href: G => { const g = thrown(G).filter(x => winLost(x) != null).pop(); return g ? `#/conclure?g=${encodeURIComponent(g.id)}&${BACK}` : '#/finales'; } },
  defendre: { what: 'Chances perdues par coup, quand tu es un peu moins bien', fmt: f1, act: 'Défendre 10 positions', href: () => `#/wood?m=defendre&${BACK}` },
  punir: { what: 'Erreurs adverses punies', fmt: v => pc(1 - v), act: 'Punir 10 erreurs', href: () => `#/wood?m=punir&${BACK}` },
};
type Card = ReturnType<typeof versusCard>;
let open: VsKey | null = null;

/** Une phrase : ce qui est sûr, dans les deux sens. */
function sentence(card: Card): string {
  const name: Record<VsKey, string> = { ouverture: 'dans l\'ouverture', milieu: 'en milieu de partie', finale: 'en finale', conclure: 'pour conclure', defendre: 'en défense', punir: 'pour punir leurs erreurs' };
  const of = (v: Verdict) => card.filter(c => c.now?.verdict === v).map(c => name[c.key]), and = (l: string[]) => l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0], up = of('mieux'), down = of('moins');
  return up.length && down.length ? `Meilleur qu'eux ${and(up)}, moins bon ${and(down)}.` : up.length ? `Meilleur qu'eux ${and(up)}.` : down.length ? `Moins bon qu'eux ${and(down)}.` : 'À égalité avec eux partout.';
}

const CX = 160, CY = 132, R = 88, RING = .6;
const at = (i: number, r: number) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [CX + r * Math.cos(a), CY + r * Math.sin(a)] as const; };
const poly = (r: (i: number) => number) => [0, 1, 2, 3, 4, 5].map(i => at(i, r(i)).map(v => v.toFixed(1)).join(',')).join(' ');
/** Les écarts vrais sont petits (quelques %) : on les grossit autour du trait « tes adversaires ». */
const reach = (v: Versus | null) => R * Math.max(.14, Math.min(1, RING + (v ? v.edge * 3 : 0)));
const LAB: [number, number, string][] = [[160, 18, 'middle'], [248, 78, 'start'], [248, 184, 'start'], [160, 244, 'middle'], [72, 184, 'end'], [72, 78, 'end']];

function radar(card: Card, on: VsKey): string {
  return `<svg class="vs-svg" viewBox="0 4 320 260" aria-hidden="true">
    <polygon class="vs-max" points="${poly(() => R)}"/>${card.map((_, i) => { const [x, y] = at(i, R); return `<line class="vs-ray" x1="${CX}" y1="${CY}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('')}
    <clipPath id="vsMe"><polygon points="${poly(i => reach(card[i].now))}"/></clipPath><polygon class="vs-me" points="${poly(i => reach(card[i].now))}"/><polygon class="vs-op" points="${poly(() => R * RING)}"/><polygon class="vs-op in" clip-path="url(#vsMe)" points="${poly(() => R * RING)}"/>
    ${card.map((c, i) => { const [x, y] = at(i, reach(c.now)), [lx, ly, an] = LAB[i]; return `<circle class="vs-dot${c.key === on ? ' on' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${c.key === on ? 6.5 : 4}"/><text class="vs-l${c.key === on ? ' on' : ''}" x="${lx}" y="${ly}" text-anchor="${an}">${c.label}</text><text class="vs-w" x="${lx}" y="${ly + 16}" text-anchor="${an}">${c.now ? WORD[c.now.verdict] : 'Trop tôt'}</text>`; }).join('')}
  </svg>${card.map((c, i) => { const [lx, ly, an] = LAB[i], left = an === 'middle' ? lx - 52 : an === 'start' ? lx - 8 : lx - 96; return `<button type="button" class="vs-hit" data-ax="${c.key}" aria-pressed="${c.key === on}" style="left:${(left / 3.2).toFixed(2)}%;top:${((ly - 24) / 2.6).toFixed(2)}%"><span class="sr">${c.label} : ${c.now ? LONG[c.now.verdict] : 'pas encore assez de parties'}</span></button>`; }).join('')}`;
}
function detail(card: Card, G: Game[], key: VsKey): string {
  const c = card.find(x => x.key === key)!, a = AX[key], v = c.now;
  if (!v) return `<div class="vs-h"><h2>${c.label}</h2></div><p class="vs-n">Pas encore assez de parties pour comparer.</p>`;
  const last = G.slice(-VS_LAST), quiet = key === 'milieu' ? store.faults.filter(f => quietReply(f) && last.some(g => g.id === f.game)).length : 0;
  return `<div class="vs-h"><h2>${c.label}</h2><span class="vs-v ${v.verdict}">${LONG[v.verdict]}</span></div>
    <p class="vs-n">${a.what}</p>
    <div class="vs-two"><div><b>${a.fmt(v.me)}</b><span>Toi</span></div><div><b>${a.fmt(v.op)}</b><span>Eux</span></div>${c.before ? `<div class="vs-old"><b>${a.fmt(c.before.me)}</b><span>Toi, avant</span></div>` : ''}</div>
    ${quiet ? `<p class="vs-n">${(10 * quiet / last.length).toFixed(1).replace('.', ',')} gaffes punies par un coup calme, sur 10 parties.</p>` : ''}
    ${v.verdict === 'mieux' || v.verdict === 'moins' ? '' : '<p class="vs-n">Cet écart peut encore venir du hasard.</p>'}
    <a class="btn block" href="${a.href(G)}">${a.act}</a>`;
}
/** `G` : tes rapides analysées, de la plus ancienne à la plus récente. */
export function playerCardHtml(G: Game[]): string {
  const card = versusCard(G); if (!card.some(c => c.now)) return '';
  const on = open ?? weakest(card), n = Math.min(VS_LAST, G.length);
  return `<div class="vsw"><section class="vs"><div class="vs-top"><b>${esc(String(store.state.settings.user || 'Toi'))}</b><span>Tes ${n} dernières rapides</span></div>
    <div class="vs-fig">${radar(card, on)}</div><p class="vs-s">${sentence(card)}</p><p class="vs-k"><i></i>Tes adversaires, au même Elo que toi</p></section>
    <section class="surf card padded vs-d" aria-live="polite">${detail(card, G, on)}</section></div>`;
}
export function bindPlayerCard(root: HTMLElement, G: Game[]) {
  root.querySelectorAll<HTMLButtonElement>('.vs-hit').forEach(b => { b.onclick = () => {
    open = b.dataset.ax as VsKey; const card = versusCard(G); root.querySelector('.vs-fig')!.innerHTML = radar(card, open); root.querySelector('.vs-d')!.innerHTML = detail(card, G, open);
    bindPlayerCard(root, G); root.querySelector<HTMLElement>(`[data-ax="${open}"]`)?.focus({ preventScroll: true }); }; });
}
