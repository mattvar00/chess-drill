import { describe, expect, it } from 'vitest';
import { inOpening } from '../src/core/drill';
import { indexBranches } from '../src/core/book';
import rep from '../src/data/repertoire.json';
import type { Game, Repertoire } from '../src/core/types';

const BR = indexBranches(rep as unknown as Repertoire);
const game = (branches: string[], status: string, ply: number | null) => ({ a: { branches, status, ply } }) as unknown as Game;

describe("une partie est-elle arrivée dans l'ouverture de sa ligne la plus proche ?", () => {
  it('non quand il sort avant les coups qui la définissent (1.e4 c5 2.h3 n\'est pas une Sveshnikov)', () => expect(inOpening(game(['B2r2'], 'gap', 2), BR)).toBe(false));
  it('oui quand il sort plus loin dans la ligne', () => expect(inOpening(game(['B2r2'], 'gap', 16), BR)).toBe(true));
  it('oui après 1.d4 d5 2.c4 e6 3.Nc3 h6', () => expect(inOpening(game(['C3s1'], 'gap', 5), BR)).toBe(true));
  it('oui quand c\'est moi qui quitte le cours', () => expect(inOpening(game(['B2r2'], 'dev', 23), BR)).toBe(true));
});
