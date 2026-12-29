/**
 * La preuve que ça sert (Progrès), et le résultat d'une ouverture (« Tes parties »). On montre tes chances après 12 coups, avec leur marge :
 * en couleur quand l'écart est sûr, en gris quand il peut venir du hasard. Le calcul est dans core/result.ts.
 */
import { exitShift, leaversOf, resultOf, spreadOf } from '../core/result';
import type { Game } from '../core/types';
import { plural } from '../ui/dom';
import { learnedSince, proof } from './trunk';

const rapid = (l: Game[]) => l.filter(g => g.tc === 'rapid'), signed = (v: number) => { const r = Math.round(v); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)}`; };
const pc = (n: number, k: number) => (n ? Math.round(100 * k / n) : 0);

/** Progrès : ce que tu apprends dans l'app se voit-il dans tes parties ? La réponse en une phrase, puis trois barres. */
export function proofCard(): string {
  const p = proof(), [bn, bk] = p.before, [an, ak] = p.after, [nn, nk] = p.never; if (an < 20 || nn < 20) return '';
  const a = 100 * ak / an, b = bn >= 20 ? 100 * bk / bn : null, n = 100 * nk / nn, one = (v: number) => (v > 99 && v < 100 ? 99 : Math.round(v)), up = b != null && a - b >= 5;
  const say = b != null && b >= 90 && a - b < 5 ? 'Pas encore beaucoup : tu as surtout appris des positions que tu jouais déjà bien.' : up ? `Oui : là où tu as appris, tu te trompes ${100 - one(a) < (100 - one(b!)) / 2 ? 'au moins deux fois moins' : 'moins'} souvent qu’avant.` : a - n >= 5 ? 'On dirait : tu joues mieux là où tu as appris.' : 'Pas encore : rien ne change dans tes parties.';
  // les fautes plutôt que les bons coups : 3, 5 et 8 se comparent d'un coup d'œil, 97, 95 et 92 non
  const top = Math.max(...[a, n, b ?? 100].map(v => 100 - one(v)), 1), line = (t: string, v: number, c = '') => `<div class="pv ${c}"><span>${t}</span><b>${100 - one(v)}</b><i><u style="width:${(100 * (100 - one(v)) / top).toFixed(0)}%"></u></i></div>`;
  return `<section class="bil"><div class="bil-t"><h2>L’app te sert-elle ?</h2><p>${say}</p></div><div class="surf card padded pvs"><h3>Tes erreurs en partie, sur 100 fois</h3>
    ${b != null ? line('Avant d’apprendre la position', b) : ''}${line('Depuis que tu l’as apprise', a, up ? 'up' : '')}${line('Positions pas encore apprises', n)}</div></section>`;
}

/** La page « Tes parties » d'une ouverture : la sortie, qui quitte la ligne, la suite, et ce que l'apprentissage a changé. */
export function resultBlock(games: Game[], all: Game[], ids: string[]): string {
  const G = rapid(games), s = spreadOf(rapid(all)), r = resultOf(G, s); if (!r || r.n < 4) return '';
  const o = leaversOf(G), tot = o.fine + o.fix + o.him, p = proof(ids), t = learnedSince(ids), x = t ? exitShift(G, t, s) : null;
  const seg = (n: number, c: string) => (n ? `<i class="${c}" style="flex:${n} 0 0">${n / tot > .1 ? n : ''}</i>` : '');
  const rest = r.restSure ? (r.rest > 0 ? `Ensuite tu fais mieux que prévu : ${signed(r.rest)} points.` : `Ensuite tu perds ce que tu avais : ${signed(r.rest)} points.`) : 'Ensuite, rien qui dépasse le hasard.';
  const learnt = p.after[0] ? `Sur les positions apprises, tu joues le bon coup ${p.after[1] === p.after[0] ? 'à chaque fois' : `${pc(...p.after)} fois sur 100`} (${plural(p.after[0], 'passage')}).` : '';
  const shift = !x ? '' : 'need' in x ? `Encore ${plural(x.need, 'partie')} pour comparer avant et après.` : `Ta sortie est passée de ${Math.round(x.before)} à ${Math.round(x.after)} %${x.sure ? '' : ', un écart encore trop petit pour être sûr'}.`;
  return `<div class="surf rz-p"><div class="rz-o"><b class="${r.sure ? (r.out > 50 ? 'up' : 'down') : ''}">${Math.round(r.out)}<small> %</small></b><span>de chances après 12 coups<small>± ${Math.round(r.err)}, ${r.sure ? 'l’écart est sûr' : 'à confirmer'}</small></span></div>
    <p>${plural(r.w, 'gagnée')}, ${plural(r.d, 'nulle')}, ${plural(r.l, 'perdue')}. ${rest}</p>
    ${tot >= 4 ? `<h3>Qui quitte la ligne le premier</h3><div class="rz-s" role="img" aria-label="Toi avec un coup aussi bon : ${o.fine}. Toi avec un coup à corriger : ${o.fix}. Lui : ${o.him}.">${seg(o.fine, 'fine')}${seg(o.fix, 'fix')}${seg(o.him, 'him')}</div><p class="rz-l"><span><i class="fine"></i>toi, aussi bon</span><span><i class="fix"></i>toi, à corriger</span><span><i class="him"></i>lui</span></p>` : ''}
    ${learnt || shift ? `<h3>Ce que tu as appris</h3><p>${[learnt, shift].filter(Boolean).join(' ')}</p>` : ''}</div>`;
}
