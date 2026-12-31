/**
 * La barre d'évaluation, au-dessus de l'échiquier : ta part à gauche, dans la couleur de tes pièces, et le chiffre en pions, de ton côté.
 * Elle lit l'évaluation déjà calculée des positions du cours ; sans mesure elle garde sa place mais se vide.
 */
import { cpOf, winPct } from '../core/winpct';
import type { Color } from '../core/types';

/** « +0,8 » en pions, de ton côté ; « mat » quand c'est forcé. */
export function pawns(e: number): string {
  if (Math.abs(e) >= 3000) return e > 0 ? 'mat' : '−mat';
  const a = Math.abs(e), v = a >= 1000 ? String(Math.round(a / 100)) : (a / 100).toFixed(1).replace('.', ',');
  return v === '0,0' ? v : (e > 0 ? '+' : '−') + v;
}
export const evalBar = (side: Color) => `<div class="evb s-${side}" id="evb" role="img" aria-label="Évaluation"><i></i><b></b></div>`;
/** Met la barre à jour. `cp` : de ton côté, en centièmes de pion ; `undefined` : pas de mesure. */
export function setEval(root: ParentNode, cp: number | undefined, side?: Color) {
  const el = root.querySelector<HTMLElement>('#evb'); if (!el) return;
  if (side) el.className = `evb s-${side}`;
  el.classList.toggle('none', cp == null); if (cp == null) return;
  el.style.setProperty('--p', String(Math.max(4, Math.min(96, winPct(cp, Math.abs(cp) >= 3000 ? cp : null)))));
  el.classList.toggle('low', cp < 0); el.querySelector('b')!.textContent = pawns(cp); el.setAttribute('aria-label', `Évaluation : ${pawns(cp)} pour toi`);
}
/** La même barre, en chances de gagner : là où tout le reste de l'écran parle en pour cent. `null` : pas de mesure. */
export function setChances(root: ParentNode, w: number | null, side?: Color) {
  setEval(root, w == null ? undefined : cpOf(w), side); const el = root.querySelector<HTMLElement>('#evb'); if (!el || w == null) return;
  el.classList.toggle('low', w < 50); el.querySelector('b')!.textContent = `${Math.round(w)} %`; el.setAttribute('aria-label', `Tes chances : ${Math.round(w)} %`);
}
