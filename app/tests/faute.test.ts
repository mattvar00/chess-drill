import { describe, expect, it } from 'vitest';
import { fauteBody, fauteLead, hot, ranger, type Coup } from '../src/ui/faute';
import { titre } from '../src/ui/notation';

const text = (h: string) => h.replace(/<img[^>]*alt="(\w?)"[^>]*>/g, '$1').replace(/<\/(strong|small|em|i)>|<span/g, m => (m === '<span' ? ' <span' : ' ')).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const C = (o: Partial<Coup> = {}): Coup => ({ i: 37, san: 'Be7', sign: '??', ...o });
describe('la bulle d\'une erreur', () => {
  it('mon fou en e7 : chaque reprise est une suite, dans l\'ordre', () => {
    const c = C({ tried: ['gxf5', 'Bxf5'] }), F = ranger(['Il répond gxf5.', 'Tu reprends avec ton pion ? Bh5+ chasse ton roi, qui ne pourra plus roquer.', 'Avec ton fou ? Bxe7 suit, et tu perds la qualité.', 'Sinon, tu perds la qualité.'], 'b', c);
    expect(F.reply).toBe('gxf5'); expect(F.head).toBe('Reprendre ne marche pas'); expect(F.rest).toEqual([]);
    expect(F.rows).toEqual([{ moves: [{ san: 'gxf5', side: 'b', i: 39 }, { san: 'Bh5+', side: 'w', i: 40 }], text: 'Tu ne pourras plus roquer' }, { moves: [{ san: 'Bxf5', side: 'b', i: 39 }, { san: 'Bxe7', side: 'w', i: 40 }], text: 'Tu perds la qualité' }]);
    expect(text(fauteLead(c, 'b', F))).toBe('19… Be7?? › 20. gxf5'); expect(text(fauteBody(F))).toContain('20… gxf5› 21. Bh5+ Tu ne pourras plus roquer');
  });
  it('la perte est le titre', () => { const F = ranger(['Il répond …Bxe4 : il prend ton pion e4 et attaque ton cavalier d5.', 'Tu perds un pion.'], 'w', C({ i: 26, san: 'Nd5' })); expect(F.head).toBe('Tu perds un pion'); expect(F.rows).toEqual([{ moves: [], text: 'Il prend ton pion e4 et attaque ton cavalier d5.' }]); });
  it('aucune raison sûre : la mesure est le titre', () => { const F = ranger(['Il répond g4.', 'Ta position baisse : 60 % avant, 34 % après.'], 'b', C()); expect([F.head, F.num]).toEqual(['Ta position baisse', '60 → 34 %']); });
  it('une seule reprise, puis un coup plus tard', () => {
    expect(ranger(['Il répond Rxa5.', 'Si tu reprends, bxa5 prend ta dame a5.', 'Sinon, tu perds la dame contre une tour.'], 'b', C({ tried: ['Qxa5'] })).rows[0]).toEqual({ moves: [{ san: 'Qxa5', side: 'b', i: 39 }, { san: 'bxa5', side: 'w', i: 40 }], text: 'Il prend ta dame a5' });
    expect(ranger(['Il répond a6.', 'Plus loin, Rxa8+ prend ta tour a8.', 'Tu perds une tour contre deux pions.'], 'b', C()).rows[0]).toEqual({ moves: [{ san: 'Rxa8+', side: 'w' }], text: 'Plus loin, il prend ta tour a8' });
    expect(ranger(['Il répond g4 : il attaque ton fou h5.', 'Puis Nxd4 prend ton cavalier d4.', 'Tu perds un cavalier.'], 'b', C()).rows[1]).toEqual({ moves: [{ san: 'Nxd4', side: 'w', i: 40 }], text: 'Il prend ton cavalier d4' });
  });
  it('rien ne se perd en route', () => {
    for (const L of [['Il répond Rxa5.', 'Si tu reprends, bxa5 prend ta dame a5.', 'Sinon, tu perds la dame contre une tour.'], ['Tu avais mieux : gagner un fou.'], ['Il répond Qh7# : c\'est mat.'], ['Il répond Nxf7.', 'Tu reprends avec ta tour ? Tu tombes à 20 %.', 'Avec l\'autre ? Tu tombes à 12 %.'], ['Il répond dxe5.', 'Si tu reprends, Qd6, puis Qd4+ fait échec.', 'Sinon, tu perds la qualité.'],
      ['Son pion e5 attaque ton cavalier. …d5 attaque son fou, mais il prend d\'abord : exf6, puis son fou se met à l\'abri. Tu perds une pièce.'], ['Bxf7+ ! Si ton roi prend, Ng5+ fait échec et sa dame attaque ton fou g4.']]) {
      const c = C(), F = ranger(L, 'b', c), t = text(fauteLead(c, 'b', F) + fauteBody(F)); for (const w of L.join(' ').match(/[NBRQK]?[a-h]?x?[a-h][1-8]|dame|tour|fou|pièce|\d+ %/g) ?? []) expect(t).toContain(w);
    }
  });
  it('une seule chose en gras par phrase, et le texte est échappé', () => { expect((hot('Nxd4 prend ta dame d4, tu perds un fou.').match(/<b>/g) ?? []).length).toBe(1); expect(hot('<i>')).toBe('&lt;i&gt;'); });
});
describe('le coup du titre est en grand', () => {
  it('dans toutes les bulles, une fois, sans toucher au reste', () => {
    expect(text(titre('<i class="stm b"></i>Joue 4…Nf6'))).toBe('Joue 4… Nf6'); expect(titre('17.exd5 : trouvé')).toContain('s-w'); expect(titre('4…Nf6')).toContain('s-b'); expect(titre('Trouve mieux')).toBe('Trouve mieux'); expect(titre('O-O tient la nulle.')).toContain('O-O'); expect(titre('<span class="a1">e4, e5</span>').match(/class="cp/g)!.length).toBe(1);
  });
});
