/**
 * Les explications écrites par le coach : un agent qui teste ses idées au moteur, puis se fait relire (nemesis/coach/CONSIGNE.md). Une erreur sans texte
 * garde l'explication des règles (core/relecture.ts, core/reason.ts). Rangées par position et par coup joué : la même erreur, où qu'elle revienne, a la même.
 */
import DATA from '../data/coach.json';

/** `cle` : la raison en quelques mots ; `mal` : pourquoi mon coup coûte ; `bon` : ce que fait le bon coup `b`. */
export interface Told { cle: string; mal: string; bon: string; b: string }
const T = DATA as Record<string, Told>;
export const toldKey = (fen: string, uci: string) => `${fen.split(' ').slice(0, 3).join(' ')}|${uci}`;
export const told = (fen: string, uci: string): Told | null => T[toldKey(fen, uci)] ?? null;
