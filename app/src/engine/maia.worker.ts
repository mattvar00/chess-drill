/// <reference lib="webworker" />
/** Maia-3 dans un Web Worker : prédit le coup qu'un humain d'un classement donné jouerait (voir engine/maia.ts). */
import { Maia3 } from 'maia3-js/web';

let model: Maia3 | null = null, loading: Promise<void> | null = null;
type Req = { id: number; type: 'load'; model: string } | { id: number; type: 'predict'; fen: string; prior: string[]; elo: number };

self.onmessage = async (e: MessageEvent<Req>) => {
  const d = e.data;
  try {
    if (d.type === 'load') {
      loading ??= (async () => {
        const r = await fetch(d.model); if (!r.ok) throw new Error('modèle Maia : HTTP ' + r.status);
        const m = new Maia3({ variant: '5m', modelBytes: await r.arrayBuffer() });
        await m.load(); model = m;
      })();
      await loading; postMessage({ id: d.id, ok: true }); return;
    }
    if (!model) throw new Error('Maia pas encore chargé');
    // topK 0 : la répartition des coups suffit, pas besoin d'évaluer chaque candidat
    const r = await model.predict({ fen: d.fen, priorMoves: d.prior, selfElo: d.elo, oppoElo: d.elo, topK: 0 });
    postMessage({ id: d.id, moves: [...r.moves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12) });
  } catch (err) { if (d.type === 'load') loading = null; postMessage({ id: d.id, error: (err as Error).message || String(err) }); }
};
