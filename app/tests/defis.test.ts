import { describe, expect, it } from 'vitest';
import defis from '../src/data/defis.json';
import suivi from '../src/data/suivi.json';

describe('les défis', () => {
  it('une phrase courte par erreur suivie', () => { const D = defis as Record<string, string[]>; expect(Object.keys(D).sort()).toEqual(Object.keys(suivi).sort());
    for (const [k, l] of Object.entries(suivi)) { expect(D[k], k).toHaveLength(l.length); for (const t of D[k]) { expect(t.length, t).toBeLessThanOrEqual(62); expect(t).not.toMatch(/[.!]$/); } } });
});
