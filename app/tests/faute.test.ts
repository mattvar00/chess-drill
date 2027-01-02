import { describe, expect, it } from 'vitest';
import { phrases, reprises } from '../src/ui/faute';
import { enMots, titre } from '../src/ui/notation';

const text = (h: string) => h.replace(/<img[^>]*alt="(\w?)"[^>]*>/g, '$1').replace(/<\/(strong|small|em|i)>|<span/g, m => (m === '<span' ? ' <span' : ' ')).replace(/<[^>]*>/g, '').replace(/&#39;/g, '\'').replace(/\s+/g, ' ').trim();
describe('la bulle d\'une erreur', () => {
  it('mon fou en e7 : la phrase, et les coups que « Montre-moi » joue', () => {
    const L = ['Il répond gxf5.', 'Tu reprends avec ton pion ? Bh5+ chasse ton roi, qui ne pourra plus roquer.', 'Avec ton fou ? Bxe7 suit, et tu perds la qualité.', 'Sinon, tu perds un pion.'];
    expect(text(phrases(L))).toBe('Son pion prend en f5. Si tu reprends avec ton pion, tu ne pourras plus roquer ; avec ton fou, tu perds la qualité.');
    expect(reprises(L, ['gxf5', 'Bxf5'])).toEqual([{ sans: ['gxf5', 'gxf5', 'Bh5+'], text: 'Tu ne pourras plus roquer' }, { sans: ['gxf5', 'Bxf5', 'Bxe7'], text: 'Tu perds la qualité' }]);
  });
  it('une seule reprise essayée', () => { const L = ['Il répond Rxa5.', 'Si tu reprends, bxa5 prend ta dame a5.']; expect(reprises(L, ['Qxa5'])).toEqual([{ sans: ['Rxa5', 'Qxa5', 'bxa5'], text: 'Il prend ta dame a5' }]); expect(reprises(L)).toEqual([]);
    expect(reprises(['Il répond dxe5.', 'Si tu reprends, Qd6, puis Qxf2+ prend ton pion f2.'], ['fxe5'])[0].text).toBe('Puis sa dame prend ton pion f2'); });
  it('court : le résultat, le moyen, et la reprise', () => { const p = (...L: string[]) => text(phrases(L));
    expect(p('Il répond …Bxe4 : il prend ton pion e4 et attaque ton cavalier d5.', 'Tu perds un pion.')).toBe('Tu perds un pion : son fou prend ton pion e4 et attaque ton cavalier d5.');
    expect(p('Il répond Rxa5.', 'Si tu reprends, bxa5 prend ta dame a5.', 'Sinon, tu perds la dame contre une tour.')).toBe('Sa tour prend en a5. Si tu reprends, son pion prend ta dame a5. Sinon, tu perds la dame contre une tour.');
    expect(p('Il répond dxe5.', 'Si tu reprends, Qd6, puis Qd4+ fait échec.')).toBe('Son pion prend en e5. Si tu reprends, sa dame vient en d6, puis sa dame vient en d4 et fait échec.');
    expect(p('Il répond Qh7# : c\'est mat.')).toBe('Sa dame vient en h7 et c\'est mat.'); expect(p('Tu avais mieux : gagner un fou.')).toBe('Tu avais mieux : gagner un fou.');
    expect(p('Il répond Nxf7.', 'Tu reprends avec ta tour ? Tu tombes à 20 %.', 'Avec l\'autre ? Tu tombes à 12 %.')).toBe('Son cavalier prend en f7. Si tu reprends avec ta tour, tu tombes à 20 % ; avec l\'autre, tu tombes à 12 %.');
    expect(p('Il répond Qh5+.', 'Ta position baisse : 60 % avant, 34 % après.')).toBe('Sa dame vient en h5 avec échec, et ta position baisse.');
    expect((phrases(['Il répond a6 : il prend ta dame d4.', 'Tu perds un fou.']).match(/<b>/g) ?? []).length).toBe(1); expect(phrases(['<i>.'])).toBe('&lt;i&gt;.'); });
  it('le coup d\'avant ne chasse pas la reprise', () => expect(text(phrases(['Il répond Rxe7+.', 'Si tu reprends, Nd6+ attaque à la fois ton roi et ta dame.', 'Ça commence au 18e coup : en c8, ta dame ne garde plus e7.']))).toMatch(/Si tu reprends, son cavalier vient en d6 et attaque.* Ça commence au 18e coup/));
});
describe('les coups avec des mots', () => {
  it('le coup du titre, puis son verdict', () => {
    const t = (h: string) => text(titre(h).replace('<span class="vd">', '|'));
    expect(t('<i class="stm b"></i>Joue 4…Nf6')).toBe('Joue cavalier f6'); expect(t('17.exd5')).toBe('Pion prend d5'); expect(t('…Be7 est une gaffe<em>1 %</em>')).toBe('Fou e7| est une gaffe1 %'); expect(titre('Trouve mieux')).toBe('Trouve mieux'); expect(t('O-O tient la nulle.')).toBe('Petit roque| tient la nulle.'); expect(titre('e4, e5').match(/class="cp/g)!.length).toBe(1);
  });
  it('dans une phrase, une case reste une case', () => { expect(enMots('d4 prend le centre. Bxf7+ ! Son pion e5 tombe, …d5 attaque, puis exf6.')).toBe('d4 prend le centre. Fou prend f7 ! Son pion e5 tombe, pion d5 attaque, puis pion prend f6.'); });
});
