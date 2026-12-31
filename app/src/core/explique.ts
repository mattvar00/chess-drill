/**
 * L'explication d'une erreur, écrite par l'app dans l'instant. Dans l'ordre : ce que mon cours dit de la position, ce que montre la suite du
 * moteur (core/reason.ts), puis ce qui se lit sur l'échiquier (core/neuf.ts). Rien de sûr à dire : une chaîne vide, jamais une phrase creuse.
 */
import type { Fault } from './analysis';
import { fenKey, Chess, tryMove, uciToObj } from './chess';
import { purpose, reasons } from './neuf';
import { reasonOf } from './reason';
import { taught } from './trunk';

const up = (t: string) => /^[a-h](x[a-h])?[1-8]/.test(t) ? t : t.charAt(0).toUpperCase() + t.slice(1);
/** Pourquoi mon coup est mauvais ; `reply` : sa punition, en coordonnées. */
export function whyBad(f: Fault | null, fen: string, san: string, reply: string[]): string { const R = f ? reasonOf(f) : null; return R?.you ? up(R.you) : [...reasons(fen, san, reply).values()][0] ?? ''; }
/** Le bon coup et sa raison : celui du cours s'il en a un ici (`book` : les coups du cours), sinon celui du moteur. */
export function whyGood(f: Fault | null, fen: string, best: string, reply: string[], book: Record<string, { user: Set<string> }>): { uci: string; san: string; text: string } | null {
  const c = new Chess(fen), L = taught(c.turn() as 'w' | 'b', fen), mine = L ? L.uci ?? [...book[fenKey(fen)]?.user ?? []][0] : undefined, uci = mine ?? best, m = tryMove(c, uciToObj(uci)); if (!m) return null;
  const R = f ? reasonOf(f) : null; return { uci, san: m.san, text: mine && L ? L.idea : R?.best ? up(R.best) : up(purpose(fen, uci, reply)) };
}
