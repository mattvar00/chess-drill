"""Mes coups du cours face au meilleur coup, à effort égal : là où valeur.json voit une perte d'au moins 2 % de chances, mesure le meilleur coup et le mien
avec le même nombre de nœuds. Sans ça, l'écart n'est souvent qu'une différence de profondeur, et la barre baisse pour rien.
Usage : python3 scripts/trunk/miens.py <part> <parts> [millions de nœuds] ; ne mesure que ce qui manque à miens.json et écrit miens-<part>.json, à y fusionner : « position après mon coup » → [meilleur, mien] (point de vue des Blancs)."""
import json, sys, os, math, chess, chess.engine
A = os.path.dirname(os.path.abspath(__file__)); D = A + '/../../src/data/'; part, parts = int(sys.argv[1]), int(sys.argv[2]); N = int(float(sys.argv[3] if len(sys.argv) > 3 else 3) * 1e6)
V = json.load(open(A + '/valeur.json')); R = json.load(open(D + 'repertoire.json')); T = json.load(open(D + 'trunk.json')); X = {l['id'] for l in T['lines'] if l.get('x')}
key = lambda b: ' '.join(b.fen().split()[:4]); W = lambda c: 100 / (1 + math.exp(-0.00368208 * max(-1500, min(1500, c)))); V[key(chess.Board())] = 25; S = {}
for bl in R['blocs']:
    for s in bl['systemes']:
        for x in s['branches']:
            if x['id'] in X: continue
            b = chess.Board()
            for m in x['moves']:
                w = b.turn; p = key(b); b.push_uci(m['uci']); q = key(b)
                if w == (bl['side'] == 'w') and (W(V[p]) - W(V[q])) * (1 if w else -1) >= 2: S[p + '|' + q] = m['uci']
OUT = f'{A}/miens-{part}.json'; O = json.load(open(OUT)) if os.path.exists(OUT) else {}; DONE = json.load(open(A + '/miens.json'))
e = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); e.configure({'Threads': 1, 'Hash': 256}); L = [k for i, k in enumerate(sorted(S)) if i % parts == part and k not in O and k not in DONE]
for i, k in enumerate(L):
    b = chess.Board(k.split('|')[0] + ' 0 1'); s = lambda **o: e.analyse(b, chess.engine.Limit(nodes=N), **o)['score'].white().score(mate_score=3000)
    O[k] = [s(), s(root_moves=[chess.Move.from_uci(S[k])])]
    if i % 10 == 0: json.dump(O, open(OUT, 'w')); print(i, len(L), flush=True)
json.dump(O, open(OUT, 'w')); e.quit(); print('fini')
