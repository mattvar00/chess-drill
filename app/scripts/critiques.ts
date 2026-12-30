/**
 * Les lignes critiques de chaque cours, pour le bot (core/torpille.ts) : celles où l'adversaire joue juste et où je ne suis pas déjà gagnant.
 * Si un cours ne connaît que des erreurs adverses, toutes ses lignes comptent. À relancer quand le cours change : npx tsx scripts/critiques.ts
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import rep from '../src/data/repertoire.json';
import { courseLines, valuesOf } from '../src/core/trunk';
import type { Repertoire } from '../src/core/types';

/** Avant ce demi-coup, peu de choix n'est pas une difficulté : c'est l'ouverture elle-même. */
const OPENING = 8, KEEP = 12;
export function critiques(): Record<string, [string, number, number, number][]> {
  const out: Record<string, [string, number, number, number][]> = {};
  for (const b of (rep as unknown as Repertoire).blocs) for (const s of b.systemes) {
    const V = valuesOf([s.id]), all = courseLines(s.id).filter(l => l.path.length > 4).map(l => ({ bad: !!V.get(l.id)?.slip, e: V.get(l.id)?.e ?? 0, x: [l.id, l.path.filter(c => c.ply >= OPENING && !c.ok.length).length, l.path.length, l.path[l.path.length - 1].ply + 1] as [string, number, number, number] }));
    const fair = all.filter(l => !l.bad && l.e < 120), L = (fair.length ? fair : all).map(l => l.x).sort((a, b) => b[1] + b[2] / 2 - a[1] - a[2] / 2).slice(0, KEEP); if (L.length) out[s.id] = L; }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) writeFileSync(new URL('../src/data/critiques.json', import.meta.url), JSON.stringify(critiques()).replace(/\],"/g, '],\n"') + '\n');
