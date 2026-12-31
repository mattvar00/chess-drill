/// <reference lib="webworker" />
/** Maia-3 dans un Web Worker : prédit le coup qu'un humain d'un classement donné jouerait (voir engine/maia.ts). */
import { Maia3 } from 'maia3-js/web';
import { patchModel } from '../core/nemesis';

let model: Maia3 | null = null, loading: Promise<void> | null = null, me: Maia3 | null = null, mine: Promise<void> | null = null;
const bytes = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Error('modèle Maia : HTTP ' + r.status); return r; };
type Req = { id: number; type: 'load'; model: string } | { id: number; type: 'moi'; model: string; delta: string } | { id: number; type: 'predict'; fen: string; prior: string[]; elo: number; who?: 'moi' };

self.onmessage = async (e: MessageEvent<Req>) => {
  const d = e.data;
  try {
    if (d.type === 'load') {
      loading ??= (async () => {
        const m = new Maia3({ variant: '5m', modelBytes: await (await bytes(d.model)).arrayBuffer() });
        await m.load(); model = m;
      })();
      await loading; postMessage({ id: d.id, ok: true }); return;
    }
    // ma copie : le même modèle, plus un petit fichier d'écarts (2 Mo) appris sur mes parties
    if (d.type === 'moi') {
      mine ??= (async () => { const [b, z] = await Promise.all([bytes(d.model).then(r => r.arrayBuffer()), bytes(d.delta)]), delta = await new Response(z.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), m = new Maia3({ variant: '5m', modelBytes: patchModel(b, delta) }); await m.load(); me = m; })();
      try { await mine; } catch (e) { mine = null; throw e; } postMessage({ id: d.id, ok: true }); return;
    }
    const net = d.who === 'moi' ? me : model; if (!net) throw new Error('Maia pas encore chargé');
    // topK 0 : la répartition des coups suffit, pas besoin d'évaluer chaque candidat
    const r = await net.predict({ fen: d.fen, priorMoves: d.prior, selfElo: d.elo, oppoElo: d.elo, topK: 0 });
    postMessage({ id: d.id, moves: [...r.moves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12) });
  } catch (err) { if (d.type === 'load') loading = null; postMessage({ id: d.id, error: (err as Error).message || String(err) }); }
};
