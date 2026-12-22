import { describe, expect, it } from 'vitest';
import { afterFault, calmKey, calmLeft, calmSet, isCalm, quietReply, threat } from '../src/core/calm';
import { replyGap, type Fault } from '../src/core/analysis';
const f = (o: Partial<Fault> & { refut?: string; san?: string }): Fault => ({ id: o.id ?? 'x', game: 'g', fen: o.fen ?? 'r4rk1/1b2bppp/pp2p3/2q3B1/4PPn1/P1NB4/1PQ3PP/3R1R1K w - - 0 19', side: o.side ?? 'w', ply: 1, theme: o.theme ?? 'Menace ignorée', phase: '', mat: 0, opp: '', date: o.date ?? '2026.12.20', result: 'L', move_no: 19, opening: '',
  best: { san: 'b4', uci: 'b2b4', score: '', desc: '', suite: '', reply: null }, played: { san: o.san ?? 'h3', uci: 'h2h3', score: '', wp_before: 65, wp_after: 23, refut: o.refut ?? '19...Ne3 20.Bxe7 Qxe7' }, ...(o.gap == null ? {} : { gap: o.gap }) });
describe('À lui de jouer', () => {
  it('garde les réponses calmes, pas les prises, les échecs, les parades ni les occasions manquées', () => {
    expect(quietReply(f({}))).toBe('Ne3'); expect(quietReply(f({ refut: '19...Nxe3' }))).toBeNull(); expect(quietReply(f({ refut: '20.Qh7+' }))).toBeNull(); expect(quietReply(f({ refut: '' }))).toBeNull();
    expect(quietReply(f({ san: 'Qe5+' }))).toBeNull(); expect(quietReply(f({ theme: 'Tactique ratée' }))).toBeNull(); });
  it('écarte une question qui a plusieurs réponses', () => { expect(isCalm(f({ gap: 27 }))).toBe(true); expect(isCalm(f({ gap: 4 }))).toBe(false); expect(isCalm(f({}))).toBe(true); });
  it("mesure l'écart du point de vue de l'adversaire", () => {
    expect(replyGap({ cp: -300, mate: null, best: null, pv: [], alt: { uci: 'a', cp: 0, mate: null } }, 'w')).toBeGreaterThan(20);
    expect(replyGap({ cp: 300, mate: null, best: null, pv: [], alt: { uci: 'a', cp: 0, mate: null } }, 'b')).toBeGreaterThan(20); expect(replyGap({ cp: 0, mate: null, best: null, pv: [] }, 'w')).toBeNull(); });
  it('dit la menace : les pièces attaquées, ou le mat', () => {
    expect(threat('r4rk1/1b2bppp/pp2p3/2q3B1/4PPn1/P1NB3P/1PQ3P1/3R1R1K b - - 0 19', 'Ne3')).toBe('Il attaque ta dame et tes deux tours.');
    expect(threat('4r1k1/3nqppp/2B5/2n5/3Q4/8/5PPP/4BRK1 w - - 1 24', 'Bc3')).toBe('Il menace mat en g7.'); });
  it('une position réussie attend sa date, les autres passent devant', () => {
    const now = Date.parse('2026-12-22'), A = f({ id: 'a' }), B = f({ id: 'b' }), st = { [calmKey('a')]: { reps: 1, due: now + 864e5 } };
    expect(calmSet([A, B], st, 5, now).map(x => x.id)).toEqual(['b']); expect(calmSet([A], st, 5, now).map(x => x.id)).toEqual(['a']); expect(calmLeft([A, B], st)).toBe(1); });
  it("part de la position d'après la faute", () => { expect(afterFault(f({ fen: 'r4rk1/1b2bppp/pp2p3/2q3B1/4PPn1/P1NB4/1PQ3PP/3R1R1K w - - 0 19' }))?.fen).toContain('/P1NB3P/'); });
});
