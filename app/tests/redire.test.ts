import { describe, expect, it } from 'vitest';
import exemples from '../scripts/qa/neuf.json';
import type { Lesson } from '../src/core/lecons';
import { merge, parse, phrases, refused, withPhrases } from '../src/core/redire';

const F = 'Ta partie du 24 décembre. En f5, ton fou se fait chasser par g4 et doit repartir. Tu perds un temps. Tes chances passent de 58 à 43 %.';
describe('redire sans rien changer', () => {
  it('accepte les mêmes faits', () => { expect(refused(F, 'Le 24 décembre, ton fou est chassé de f5 par g4 : il repart et tu perds un temps. Tes chances passent de 58 à 43 %.')).toBeNull(); expect(refused(F, F)).toBeNull(); });
  it('refuse ce qui change un fait', () => {
    expect(refused(F, F.replace('g4', 'h4'))).toBe('coups'); expect(refused(F, F.replace('43', '34'))).toBe('chiffres'); expect(refused(F, F.replace('ton fou', 'son fou'))).toBe('camp');
    expect(refused(F, F.replace('Tu perds un temps', 'Tu perds un temps et ton roi est faible'))).toBe('camp'); expect(refused(F, F.replace('un temps', 'un temps, la colonne est ouverte'))).toBe('idée ajoutée');
    expect(refused(F, F.replace('Tu perds', 'Vous perdez'))).toBe('ton'); expect(refused(F, null)).toBe('vide'); expect(refused('…dxc4 prend.', 'Alors dxc4 prend.')).toBe('coups'); });
  it('une réponse bancale laisse la leçon intacte', () => { for (const L of Object.values(exemples as unknown as Record<string, Lesson>)) { const P = phrases(L); expect(withPhrases(L, P)).toEqual(L); expect(merge(P, null).text).toEqual(P); expect(merge(P, P.slice(1)).kept).toBe(0); expect(merge(P, P).kept).toBe(P.length); } });
  it('lit un tableau entouré de texte', () => { expect(parse('Voici : ["a","b"] fin')).toEqual(['a', 'b']); expect(parse('rien')).toBeNull(); expect(parse('[oups]')).toBeNull(); });
});
