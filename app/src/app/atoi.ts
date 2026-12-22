/**
 * « À toi de jouer » : là où tes ouvertures dérapent, un peu après la fin de tes lignes. Le coup de l'adversaire se joue, tu trouves
 * mieux que ce que tu as joué ; tout coup aussi bon que le meilleur convient. Voir core/early.ts pour le choix, five.ts pour la séance.
 */
import { Chess, tryMove, type Move } from '../core/chess';
import type { Fault } from '../core/analysis';
import { earlyKey, earlyLeft, earlySet, fits } from '../core/early';
import { esc } from '../ui/dom';
import { WHY } from './debrief';
import { sanTokens } from './explorer';
import { mountFive, type Ask } from './five';
import { familyNameOf, openingOfGame, slipsIn } from './openings';
import { store } from './store';

/** Le coup adverse qui mène à la position, et la position d'avant. */
function before(f: Fault): { from: string; intro: Move | null } {
  const g = store.games.find(x => x.id === f.game), c = new Chess(); if (g) for (const s of g.sans.slice(0, f.ply - 1)) if (!tryMove(c, s)) return { from: f.fen, intro: null };
  const from = c.fen(), intro = g && f.ply ? tryMove(c, g.sans[f.ply - 1]) : null; return intro ? { from, intro } : { from: f.fen, intro: null };
}
function ask(f: Fault): Ask | null {
  const { from, intro } = before(f), num = (n: number, w: boolean, s: string) => `${n}${w ? '.' : '…'}${s}`, w = f.side === 'w', re = sanTokens(f.played.refut)[0], name = familyNameOf(openingOfGame(f.game));
  return { from, intro, fen: f.fen, want: f.best.uci, ok: u => fits(f, u), sub: name || `Contre ${f.opp}`,
    why: intro ? `Il vient de jouer ${esc(num(w ? f.move_no - 1 : f.move_no, !w, intro.san))}. Contre ${esc(f.opp)}, c'est ici que ça a dérapé.` : `Contre ${esc(f.opp)}, c'est ici que ça a dérapé.`,
    miss: x => x.from + x.to === f.played.uci.slice(0, 4) ? [`${x.san} est le coup de la partie`, re ? `Il répond ${re}. Trouve mieux.` : 'Trouve mieux.'] : [`Il y a mieux que ${x.san}`, 'Que veut-il faire ? Quelle pièce n\'est pas encore sortie ?'],
    after: other => `${other ? `<p class="punch">Aussi bon que ${esc(num(f.move_no, w, f.best.san))}.</p>` : ''}<p>Dans la partie : ${esc(num(f.move_no, w, f.played.san))}${re ? `, et il répond ${esc(num(w ? f.move_no : f.move_no + 1, !w, re))}` : ''}.${WHY[f.theme] ? ` ${WHY[f.theme]}.` : ''}</p>`,
    lines: [{ label: 'Le bon coup', sans: [f.best.san, ...sanTokens(f.best.suite)] }, { label: 'Ton coup dans la partie', sans: [f.played.san, ...sanTokens(f.played.refut)] }], peek: 'Trouve un bon coup, ou affiche la solution, pour explorer la position.' };
}
/** `sys` : une seule ouverture ; sans lui, toutes, mélangées. */
export function mountAtoi(root: HTMLElement, sys: string | null, back: string, header: (sub: string, count: string) => void) {
  const pool = () => slipsIn(sys);
  return mountFive(root, { name: 'À toi de jouer', lead: 'À toi de jouer', key: earlyKey, pick: () => earlySet(pool(), store.state.fault, f => familyNameOf(openingOfGame(f.game))), ask, left: () => earlyLeft(pool(), store.state.fault), url: `#/atoi${sys ? `?o=${sys}` : ''}` }, back, header);
}
