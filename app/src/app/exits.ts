/**
 * Sorties d'ouverture : ce que le scan de tes parties trouve dans les 15 premiers coups.
 * Deux listes seulement : les erreurs adverses à punir, et les coups adverses à connaître. Tes propres oublis restent sur la page
 * de chaque ouverture (« À corriger »), les lignes déjà apprises dans les ouvertures ; l'indicateur suivi est dans Progrès.
 */
import { punishWeeks } from '../core/scan';
import { store } from './store';

/** L'indicateur : erreurs adverses punies sur les 4 dernières semaines, et la tendance par rapport aux 4 d'avant. */
export function punishRate() {
  const w = punishWeeks(store.games, 8), sum = (xs: typeof w) => xs.reduce((a, x) => ({ e: a.e + x.errors, p: a.p + x.punished }), { e: 0, p: 0 });
  return { weeks: w, now: sum(w.slice(4)), before: sum(w.slice(0, 4)) };
}
