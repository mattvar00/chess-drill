"""L'évaluation de toutes les positions du cours par Stockfish (blancs, centièmes de pion ; 3000 : mat), dans scripts/trunk/valeur.json.
Ne mesure que ce qui manque, puis remesure plus longtemps autour des coups qui coûtent au moins 3,5 % de chances de gain : le verdict ?! ? ?? en dépend.
Usage, après build.mjs : python3 scripts/trunk/valeur.py [secondes] && python3 scripts/trunk/roles.py"""
import json, sys, os, math, chess, chess.engine
A = os.path.dirname(os.path.abspath(__file__)); D = A + '/../../src/data/'; OUT = A + '/valeur.json'; sec = float(sys.argv[1]) if len(sys.argv) > 1 else .5
R = json.load(open(D + 'repertoire.json')); T = json.load(open(D + 'trunk.json')); X = {l['id'] for l in T['lines'] if l.get('x')}; V = json.load(open(OUT)) if os.path.exists(OUT) else {}
key = lambda b: ' '.join(b.fen().split()[:4]); W = lambda c: 100 / (1 + math.exp(-0.00368208 * max(-1500, min(1500, c)))); V[key(chess.Board())] = 25; P = []; new = set()
for bl in R['blocs']:
    for s in bl['systemes']:
        for x in s['branches']:
            if x['id'] in X: continue
            b = chess.Board()
            for m in x['moves']: w = b.turn; p = key(b); b.push_uci(m['uci']); P.append((p, key(b), w))
for c in T['cards']: b = chess.Board(c['fen']); w = b.turn; p = key(b); b.push_uci(c['uci']); P.append((p, key(b), w))
e = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); e.configure({'Threads': 1, 'Hash': 256})
def run(keys, t):
    for i, k in enumerate(keys):
        V[k] = e.analyse(chess.Board(k + ' 0 1'), chess.engine.Limit(time=t))['score'].white().score(mate_score=3000)
        if i % 50 == 0: json.dump(V, open(OUT, 'w'), separators=(',', ':'), indent=0); print(i, len(keys), flush=True)
new = {k for p, q, _ in P for k in (p, q) if k not in V}; run(sorted(new), sec)
run(sorted({k for p, q, w in P if (p in new or q in new) and (W(V[p]) - W(V[q])) * (1 if w else -1) >= 3.5 for k in (p, q)}), sec * 5)
json.dump({k: V[k] for k in sorted(V)}, open(OUT, 'w'), separators=(',', ':'), indent=0); e.quit(); print('fini', len(V))
