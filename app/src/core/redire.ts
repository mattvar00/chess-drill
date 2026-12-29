/**
 * Rendre plus agréables les phrases des leçons de la nuit. Les règles (core/neuf.ts) ont trouvé les faits ; un modèle de langue peut les redire,
 * jamais en ajouter. Chaque phrase est comparée à l'originale : mêmes coups, mêmes cases, mêmes chiffres, mêmes camps, aucune idée d'échecs
 * nouvelle. Au moindre écart, on garde l'originale. Logique pure : l'appel au modèle est dans scripts/redire.ts.
 */
import type { Lesson } from './lecons';

/** Les phrases d'une leçon que le modèle peut redire, dans l'ordre. Les titres et les règles à retenir n'y sont pas. */
export const phrases = (L: Lesson): string[] => L.i.flatMap(x => [x.i, ...x.s.map(s => s.t)]);
export function withPhrases(L: Lesson, T: string[]): Lesson { let k = 0; return { ...L, i: L.i.map(x => ({ ...x, i: T[k++], s: x.s.map(s => ({ ...s, t: T[k++] })) })) }; }

const flat = (t: string) => t.replace(/[’]/g, "'").replace(/[\u00a0\u202f]/g, ' ');
const MOVE = /…?(?:O-O(?:-O)?|[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?)[+#]?/g;
const moves = (t: string) => [...new Set(flat(t).match(MOVE) ?? [])].sort();
const nums = (t: string) => (flat(t).replace(MOVE, ' ').match(/\d+(?:,\d+)?/g) ?? []).sort();
const PIECE = 'pions?|cavaliers?|fous?|tours?|dame|roi|pièces?|chances|partie';
/** « ton fou », « son cavalier » : à qui est la pièce. Une phrase qui change de camp est fausse. */
const owners = (t: string) => new Set([...flat(t).toLowerCase().matchAll(new RegExp(`\\b(ton|ta|tes|son|sa|ses)\\s+(?:\\S+\\s+)?(${PIECE})\\b`, 'g'))].map(m => `${m[1][0]}:${m[2].replace(/s$/, '')}`));
/** Les idées d'échecs qu'une phrase n'a pas le droit d'ajouter. */
const IDEAS = ['échec', 'mat', 'clou', 'fourchette', 'enfilade', 'découverte', 'colonne', 'diagonale', 'roque', 'roqu', 'roi', 'sacrifi', 'gambit', 'attaqu', 'défend', 'menac', 'gagn', 'perd', 'initiative', 'espace', 'développ', 'structure', 'doubl', 'isol', 'faibl', 'finale', 'centre', 'échang', 'chass', 'piège'];
const ideas = (t: string) => { const s = flat(t).toLowerCase(); return IDEAS.filter(w => new RegExp(`(?<![a-zà-ÿ])${w}`).test(s)); };
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Pourquoi on refuse une phrase redite, ou null si elle dit exactement la même chose. */
export function refused(from: string, to: unknown): string | null {
  if (typeof to !== 'string' || to.trim().length < 12) return 'vide';
  if (to.length > from.length * 1.35 + 25) return 'trop longue';
  if (/\b(vous|votre|vos|on|nous)\b/i.test(to) || /[*_#`<>{}[\]]|—|\.\.\./.test(to)) return 'ton';
  if (!same(moves(from), moves(to))) return 'coups'; if (!same(nums(from), nums(to))) return 'chiffres';
  const o = owners(from); if ([...owners(to)].some(x => !o.has(x))) return 'camp';
  const w = ideas(from); if (ideas(to).some(x => !w.includes(x))) return 'idée ajoutée';
  return null;
}
/** Remplace chaque phrase par sa version redite quand elle est fidèle. */
export function merge(from: string[], to: unknown): { text: string[]; kept: number; why: string[] } {
  const T = Array.isArray(to) && to.length === from.length ? to : [], why: string[] = []; let kept = 0;
  const text = from.map((f, i) => { const r = refused(f, T[i]); if (r) { why.push(r); return f; } kept++; return (T[i] as string).trim(); }); return { text, kept, why };
}
export const SYSTEM = `Tu réécris les phrases d'une app d'échecs pour un joueur de 1950 Elo. Tu parles comme un ami qui a regardé ses parties avec lui : simple, direct, chaleureux sans en faire trop.
Tu tutoies. « ton » et « ta » : lui. « son » et « sa » : son adversaire. Ne change jamais de camp.
Règles absolues :
- Redis exactement les mêmes faits. N'ajoute aucune idée, aucune raison, aucun conseil.
- Garde tous les coups et toutes les cases, écrits à l'identique (…dxc4, Bf4, f3), et tous les chiffres en chiffres.
- Une à trois phrases courtes par élément, pas plus longues que l'original. Pas de tiret long, pas d'exclamation, pas de compliment.
- Relie les phrases entre elles : la deuxième découle de la première.
Tu reçois un tableau JSON de phrases. Réponds seulement par un tableau JSON de même longueur, dans le même ordre.
Exemple : ["Ta partie du 3 mai. En g4, ton cavalier se fait chasser par h3 et doit repartir. Tu perds un temps. Tes chances passent de 52 à 45 %."]
Réponse : ["Le 3 mai, dans ta partie, h3 arrive tout de suite sur ton cavalier en g4 : il doit repartir et tu perds un temps. Tes chances passent de 52 à 45 %."]`;
/** Le tableau JSON d'une réponse, même entouré de texte. */
export function parse(out: string): unknown { const a = out.indexOf('['), b = out.lastIndexOf(']'); if (a < 0 || b <= a) return null; try { return JSON.parse(out.slice(a, b + 1)); } catch { return null; } }
