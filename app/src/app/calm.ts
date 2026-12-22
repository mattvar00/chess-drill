/**
 * « À lui de jouer » : la position juste après une de tes gaffes, vue de ton côté comme en partie. Tu joues le coup de l'adversaire,
 * un coup calme qui te punissait. Le choix des positions est dans core/calm.ts, la séance dans five.ts.
 */
import { Chess, tryMove, uciOf } from '../core/chess';
import type { Fault } from '../core/analysis';
import { afterFault, calmKey, calmLeft, calmSet, calmWhy, quietReply } from '../core/calm';
import { esc } from '../ui/dom';
import { sanTokens } from './explorer';
import { mountFive, type Ask } from './five';
import { store } from './store';

function ask(f: Fault): Ask | null {
  const a = afterFault(f), san = quietReply(f), m = a && san ? tryMove(new Chess(a.fen), san) : null; if (!a || !san || !m) return null;
  const mine = (s: string) => `${f.move_no}${f.side === 'w' ? '.' : '…'}${s}`, real = store.games.find(x => x.id === f.game)?.sans[f.ply + 1];
  return { from: f.fen, intro: a.move, fen: a.fen, want: uciOf(m), sub: `Contre ${f.opp}`, why: `Tu viens de jouer ${esc(mine(f.played.san))}. Trouve son coup : ni échec, ni prise.`,
    miss: x => [`${x.san} ${x.captured ? 'est une prise' : x.san.includes('+') ? 'est un échec' : 'ne suffit pas'}`, x.captured || x.san.includes('+') ? 'Cherche un coup calme, qui crée une menace.' : 'Que pourrait-il attaquer, ou préparer, en un coup ?'],
    after: () => `<p class="punch">${esc(calmWhy(f))}</p><p>Il fallait jouer ${esc(mine(f.best.san))}.${real ? (real.replace(/[+#]/g, '') === san ? ' Dans la partie, il l\'a trouvé.' : ' Dans la partie, il ne l\'a pas vu.') : ''}</p>`,
    lines: [{ label: 'Son coup', sans: sanTokens(f.played.refut) }], peek: 'Trouve son coup, ou affiche la solution, pour explorer la position.' };
}
export const mountCalm = (root: HTMLElement, back: string, header: (sub: string, count: string) => void) =>
  mountFive(root, { name: 'À lui de jouer', lead: 'À lui de jouer', key: calmKey, pick: () => calmSet(store.faults, store.state.fault), ask, left: () => calmLeft(store.faults, store.state.fault), url: '#/calme' }, back, header);
