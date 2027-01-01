import { describe, expect, it } from 'vitest';
import { fauteBody, fauteLead, hot, ranger } from '../src/ui/faute';

const text = (h: string) => h.replace(/<\/(strong|small|span|b)>/g, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
describe('la bulle d\'une erreur', () => {
  it('mon fou en e7 : une ligne par reprise, avec sa pièce', () => {
    const F = ranger(['Il répond gxf5.', 'Tu reprends avec ton pion ? Bh5+ chasse ton roi, qui ne pourra plus roquer.', 'Avec ton fou ? Bxe7 suit, et tu perds la qualité.'], 'b');
    expect(F.reply).toBe('gxf5'); expect(F.head).toBe('Reprendre ne marche pas'); expect(F.rows.map(r => r.k)).toEqual(['bp', 'bb']); expect(F.rest).toEqual([]);
    expect(text(fauteBody(F))).toBe('Reprendre ne marche pas Tu ne pourras plus roquer Avec ton pion, Bh5+ le chasse. Tu perds la qualité Avec ton fou, Bxe7 suit.');
    expect(text(fauteLead('19…Be7', 'blunder', '??', 'Gaffe', F))).toContain('il répond gxf5');
  });
  it('la perte est le titre, sa pièce est devant la raison', () => {
    const F = ranger(['Il répond …Bxe4 : il prend ton pion e4 et attaque ton cavalier d5.', 'Tu perds un pion.'], 'w');
    expect(F.head).toContain('Tu perds un pion'); expect(F.rows).toEqual([{ k: 'bb', b: 'Il prend ton pion e4 et attaque ton cavalier d5.' }]);
  });
  it('aucune raison sûre : la mesure est le titre', () => expect(text(ranger(['Il répond g4.', 'Ta position baisse : 60 % avant, 34 % après.'], 'b').head)).toBe('Ta position baisse 60 → 34 %'));
  it('rien ne se perd en route', () => {
    for (const L of [['Il répond Rxa5.', 'Si tu reprends, bxa5 prend ta dame a5.', 'Sinon, tu perds la dame contre une tour.'], ['Tu avais mieux : gagner un fou.'], ['Il répond Qh7# : c\'est mat.'], ['Il répond Nxf7.', 'Tu reprends avec ta tour ? Tu tombes à 20 %.', 'Avec l\'autre ? Tu tombes à 12 %.'],
      ['Son pion e5 attaque ton cavalier. …d5 attaque son fou, mais il prend d\'abord : exf6, puis son fou se met à l\'abri. Tu perds une pièce.'], ['Bxf7+ ! Si ton roi prend, Ng5+ fait échec et sa dame attaque ton fou g4.']]) {
      const F = ranger(L, 'b'), t = text(fauteLead('1…a6', 'mistake', '?', 'Erreur', F) + fauteBody(F)); for (const w of L.join(' ').match(/[NBRQK]?[a-h]?x?[a-h][1-8]|dame|tour|fou|pièce|\d+ %/g) ?? []) expect(t).toContain(w);
    }
  });
  it('une perte déjà dite ne se répète pas', () => { const L = (x: string) => ranger(['Il répond gxf5.', 'Tu reprends avec ton pion ? Tu tombes à 20 %.', 'Avec ton fou ? Bxe7 suit, et tu perds la qualité.', `Sinon, tu perds ${x}.`], 'b').rest.length; expect(L('la qualité')).toBe(0); expect(L('un pion')).toBe(1); });
  it('une seule chose en rouge par phrase, et le texte est échappé', () => { expect((hot('Nxd4 prend ta dame d4, tu perds un fou.').match(/ft-x/g) ?? []).length).toBe(1); expect(hot('<i>')).toBe('&lt;i&gt;'); });
});
