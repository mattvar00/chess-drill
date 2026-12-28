import { readFileSync, writeFileSync } from 'node:fs'; import { Maia3 } from 'maia3-js';
const Q = JSON.parse(readFileSync('/tmp/mq.json', 'utf8')) as { fen: string; prior: string[] }[], m = new Maia3({ variant: '5m' }); await m.load(); const out: unknown[] = []; const t = Date.now();
for (let i = 0; i < Q.length; i += 32) { const r = await m.predictBatch(Q.slice(i, i + 32).map(q => ({ fen: q.fen, priorMoves: q.prior, selfElo: 1900, oppoElo: 1900 })), { maxBatchSize: 32, topK: 0 }); for (const x of r) out.push([...x.moves.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([u, p]) => [u, +p.toFixed(3)])); if (i % 640 === 0) console.log(i, Q.length, (Date.now() - t) / 1000); }
writeFileSync('/tmp/mr.json', JSON.stringify(out)); console.log('fini');
