import { describe, expect, it } from 'vitest';
import { Chess, tryMove, uciToObj, type Move } from '../src/core/chess';
import { dite, dites, ideeDe } from '../src/core/idee';
import { does } from '../src/core/relecture';
import pieges from '../src/data/pieges.json';

const coup = (fen: string, san: string) => tryMove(new Chess(fen), san)!;
const apres = (fen: string, san: string) => { const c = new Chess(fen); tryMove(c, san); return c.fen(); };

describe('dite : ce que la bulle dit de son coup', () => {
  it('prend la phrase du coup, pas la suite', () => {
    expect(dite(['Il répond …Nc3 : il attaque à la fois ta dame et ta tour.', 'Tu perds la qualité.'], 'Nc3')).toContain('ta dame et ta tour');
    expect(dite(['…Nxd4 prend ton pion. Ensuite …Nc2+ attaque à la fois ton roi et ta tour.'], 'Nxd4')).toBe(' prend ton pion');
    expect(dite(['…Bd6 sort son fou, puis …Nc2+ attaque ta tour.'], 'Bd6')).not.toContain('attaque');
  });
  it('se tait quand la bulle n\'en parle pas', () => {
    expect(dite(['Tu avais mieux : gagner un fou.'], 'Nc3')).toBeNull(); expect(dite(['Il répond Rad1.'], 'd1')).toBeNull(); expect(dite(['Il répond e8=Q+.'], 'e8')).toBeNull();
  });
});

describe('ideeDe : ce que l\'échiquier dessine', () => {
  const prise = apres('r3kb1r/7p/p3b1p1/1pp1NpB1/4n1P1/5B2/PP3P1P/R2R2K1 b kq - 1 19', 'Be7');
  it('une prise : son coup, et la pièce visée', () => expect(ideeDe(prise, coup(prise, 'gxf5'), '', true)).toEqual({ genre: 'prise', traits: [{ from: 'g4', to: 'f5', knight: false }], cadres: ['f5'] }));
  it('une prise en passant vise le pion, pas la case vide', () => { const f = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'; expect(ideeDe(f, coup(f, 'exd6'), '', true)?.cadres).toEqual(['d5']); });
  const fourche = '4k3/8/8/3n4/8/8/1P6/R2QK3 b - - 0 1';
  it('une attaque : les pièces nommées, depuis la pièce posée', () => {
    const m = coup(fourche, 'Nc3'), t = 'Il attaque ta dame.'; expect(ideeDe(fourche, m, t, false)).toEqual({ genre: 'attaque', traits: [{ from: 'c3', to: 'd1' }], cadres: ['d1'] });
    expect(ideeDe(fourche, m, t, true)).toEqual({ genre: 'attaque', traits: [{ from: 'd5', to: 'c3', knight: true }], cadres: ['d1'] });
  });
  it('une attaque annoncée que l\'échiquier dément ne se dessine pas', () => { expect(ideeDe(fourche, coup(fourche, 'Nc3'), 'Il attaque ta tour.', false)).toBeNull(); expect(ideeDe(fourche, coup(fourche, 'Nb6'), 'Il attaque ta dame.', false)).toBeNull(); });
  it('un coup dont on ne dit rien ne se dessine pas', () => expect(ideeDe(fourche, coup(fourche, 'Nc3'), 'Il joue …Nc3.', false)).toBeNull());
  it('« ton pion » n\'en montre qu\'un : celui que rien ne garde, ou aucun', () => { const f = 'r1bqk1nr/ppp2ppp/2n5/4P3/1BP5/4pN2/PP3PPP/RN1QKB1R b KQkq - 0 1'; expect(ideeDe(f, coup(f, 'Qd4'), 'Il attaque ton pion.', false)?.cadres).toEqual(['b2']); const g = '4k3/8/8/3n4/8/8/P3P3/7K b - - 0 1'; expect(ideeDe(g, coup(g, 'Nc3'), 'Il attaque ton pion.', false)).toBeNull(); });
  it('ce que fera le coup d\'après n\'est pas à lui', () => expect(ideeDe(fourche, coup(fourche, 'Nc3'), 'Puis …Nxd1 attaque ta dame.', false)).toBeNull());
  it('un échec va au roi, même à la découverte', () => { const f = '4k3/8/8/8/4n3/8/8/K3R3 w - - 0 1', g = 'k3r3/8/8/8/4n3/8/8/4K3 b - - 0 1'; expect(ideeDe(f, coup(f, 'Rxe4+'), 'Il fait échec.', false)?.cadres).toEqual(['e8']); expect(ideeDe(g, coup(g, 'Nc5+'), 'Il fait échec.', false)).toEqual({ genre: 'attaque', traits: [{ from: 'e8', to: 'e1' }], cadres: ['e1'] }); });
  const mat = 'r4rk1/ppp2p1p/3p1p2/8/8/3B4/PPP2PPP/R2QR1K1 w - - 0 1';
  it('une menace de mat : la case du mat, si le mat existe', () => {
    const m = coup(mat, 'Qh5'); expect(ideeDe(mat, m, 'Il menace mat en h7.', false)).toEqual({ genre: 'menace', traits: [{ from: 'h5', to: 'h7', knight: false }], cadres: ['h7'] });
    expect(ideeDe(mat, m, 'Il menace mat en h7.', true)?.traits[0]).toEqual({ from: 'd1', to: 'h5', knight: false }); expect(ideeDe(mat, coup(mat, 'Qd2'), 'Il menace mat en h7.', false)).toBeNull();
  });
});

describe('une menace dite dans sa propre phrase', () => {
  const f = '4k3/8/8/3n4/8/8/8/3QK3 b - - 0 1', L = ['Il répond …Nc3.', 'Il menace de gagner la dame en d1.'];
  it('se dessine avec le coup, si une seule pièce peut prendre', () => { expect(ideeDe(f, coup(f, 'Nc3'), dites(L, 'Nc3')!, true)).toEqual({ genre: 'menace', traits: [{ from: 'd5', to: 'c3', knight: true }], cadres: ['d1'] }); expect(ideeDe(f, coup(f, 'Nb6'), 'Il menace de gagner la dame en d1.', true)).toBeNull(); });
  it('et pas quand la bulle ne parle pas du coup', () => expect(dites(['Tu avais mieux : gagner un fou.', L[1]], 'Nc3')).toBeNull());
});
describe('sur les vrais pièges', () => {
  it('chaque flèche part d\'une pièce à lui et touche une pièce à moi', () => {
    let n = 0; for (const [k, v] of Object.entries(pieges as unknown as Record<string, { m: string }>).filter((_, i) => i % 9 === 0)) { const c = new Chess(`${k.slice(2)} - 0 1`);
      const mine = tryMove(c, uciToObj(v.m)); if (!mine) continue; const f = c.fen();
      for (const m of c.moves({ verbose: true }) as Move[]) { const t = does(f, m, false), I = ideeDe(f, m, t, false); if (!I) continue; n++; const g = new Chess(f); tryMove(g, m.san);
        for (const x of I.traits) { expect(g.get(x.from as never)?.color).toBe(m.color); if (I.genre === 'attaque') { const p = g.get(x.to as never)!; expect(p.color).not.toBe(m.color); expect(g.attackers(x.to as never, m.color)).toContain(x.from); } } } }
    expect(n).toBeGreaterThan(40);
  });
});
