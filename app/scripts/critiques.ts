/**
 * Les lignes critiques de chaque cours, pour le bot (core/torpille.ts) : celles où l'adversaire joue juste et où je ne suis pas déjà gagnant.
 * Une ligne s'arrête avant le premier coup adverse qui coûte 4 points de chances ou plus (src/data/cadeaux.json, écrit par nemesis/cadeaux.py) :
 * le Némésis ne fait pas de cadeau. Un cours où il n'en reste aucune assez longue n'a pas de ligne critique. À relancer quand le cours change : npx tsx scripts/critiques.ts
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import rep from '../src/data/repertoire.json';
import gifts from '../src/data/cadeaux.json';
import { courseLines, valuesOf } from '../src/core/trunk';
import type { Repertoire } from '../src/core/types';

/** Sous cette longueur, en demi-coups, une ligne coupée n'apprend plus rien. */
const LEAST = 12, GIFT = gifts as Record<string, number>;
/** Avant ce demi-coup, peu de choix n'est pas une difficulté : c'est l'ouverture elle-même. */
const OPENING = 8, KEEP = 12;
export function critiques(): Record<string, [string, number, number, number][]> {
  const out: Record<string, [string, number, number, number][]> = {};
  for (const b of (rep as unknown as Repertoire).blocs) for (const s of b.systemes) {
    const V = valuesOf([s.id]), all = courseLines(s.id).filter(l => l.path.length > 4).map(l => { const end = GIFT[l.id] ?? 999, path = l.path.filter(c => c.ply < end), ply = path.length ? path[path.length - 1].ply + 1 : 0;
      return { bad: !!V.get(l.id)?.slip || ply < LEAST, e: V.get(l.id)?.e ?? 0, x: [l.id, path.filter(c => c.ply >= OPENING && !c.ok.length).length, path.length, ply] as [string, number, number, number] }; });
    const L = all.filter(l => !l.bad && l.e < 120).map(l => l.x).sort((a, b) => b[1] + b[2] / 2 - a[1] - a[2] / 2).slice(0, KEEP); if (L.length) out[s.id] = L; }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(new URL('../src/data/critiques.json', import.meta.url), JSON.stringify(critiques()).replace(/\],"/g, '],\n"') + '\n');
