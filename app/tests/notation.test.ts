import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/ui/board', () => ({ pieceSrc: (p: string) => p }));
import { figs } from '../src/ui/notation';
const t = (s: string) => figs(s).replace(/<img[^>]*alt="(\w)"[^>]*>/g, '[$1]');
describe('un seul langage pour les coups', () => {
  it('dessine la pièce et garde le coup d\'un seul tenant', () => { expect(t('20.Kh1, joué')).toBe('<span class="nb">20.[K]h1</span>, joué'); expect(t('Avec 21…Rxe2, tu perds')).toBe('Avec <span class="nb">21…[R]xe2</span>, tu perds'); expect(t('<b>4.Nf3</b>')).toBe('<b><span class="nb">4.[N]f3</span></b>'); expect(t('puis …Nf6+ et Qa4')).toBe('puis <span class="nb">…[N]f6+</span> et <span class="nb">[Q]a4</span>'); });
  it('ne touche ni aux pions, ni aux mots, ni aux balises', () => { for (const s of ['e4 puis cxd5', 'O-O', 'Benoni', '<a href="#/x?m=Nf3">d4</a>', 'B12s2']) expect(t(s)).toBe(s); });
});
