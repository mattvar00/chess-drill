/** Maia 3 en service, une question par ligne : { fen, prior } → les coups les plus probables d'un humain de ce niveau, [uci, probabilité]. Pour suites.py. */
import { createInterface } from 'node:readline';
import { Maia3 } from 'maia3-js';
const maia = new Maia3({ variant: '5m' }); await maia.load(); const elo = Number(process.argv[2] ?? 1900);
console.log('prêt');
for await (const l of createInterface({ input: process.stdin })) { const q = JSON.parse(l) as { fen: string; prior: string[] };
  const [r] = await maia.predictBatch([{ fen: q.fen, priorMoves: q.prior, selfElo: elo, oppoElo: elo }], { maxBatchSize: 1, topK: 0 });
  console.log(JSON.stringify([...r.moves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([u, p]) => [u, +p.toFixed(3)]))); }
