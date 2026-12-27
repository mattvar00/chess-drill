"""L'évaluation de chaque position du cours, vers src/data/lignes.json : pour chaque position où c'est à moi, dans l'ordre où trunk.json les
cite la première fois, [avant mon coup, après mon coup], de mon côté, en centièmes de pion (3000 : mat). À relancer après trunk.json (tests/trunk.test.ts le vérifie)."""
import json, os, math, chess
A = os.path.dirname(os.path.abspath(__file__)); D = A + '/../../src/data/'; R = json.load(open(D + 'repertoire.json')); T = json.load(open(D + 'trunk.json'))
V = json.load(open(A + '/valeur.json'))
key = lambda b: ' '.join(b.fen().split()[:4]); V[key(chess.Board())] = 25
B = {x['id']: (bl['side'], x['moves']) for bl in R['blocs'] for s in bl['systemes'] for x in s['branches']}; ids = list(dict.fromkeys(i for l in T['lines'] for i in l['ids'])); P = {}
for c in T['cards']:
    b = chess.Board(c['fen']); a = key(b); b.push_uci(c['uci']); P[c['id']] = (c['side'], a, key(b))
for l in T['lines']:
    side, mv = B[l['id']]; b = chess.Board(); k = 0
    for m in mv:
        if k >= len(l['ids']): break
        mine = b.turn == (side == 'w'); a = key(b); b.push_uci(m['uci'])
        if mine: P.setdefault(l['ids'][k], (side, a, key(b))); k += 1
# Une barre cohérente : la position avant mon coup vaut ce que vaut mon coup, sauf s'il perd vraiment (au moins 2 % de chances) face au meilleur, mesurés à effort égal (miens.py).
M = json.load(open(A + '/miens.json')); W = lambda c: 100 / (1 + math.exp(-0.00368208 * max(-1500, min(1500, c)))); clip = lambda v: 3000 * (1 if v > 0 else -1) if abs(v) > 2000 else max(-1500, min(1500, v))
O = []; miss = []; bas = 0
for i in ids:
    s, a, c = P[i]; z = 1 if s == 'w' else -1; v = V.get(c); m = M.get(a + '|' + c)
    if v is None or a not in V: miss.append(i)
    after = clip((v or 0) * z); before = after
    if m and W(m[0] * z) - W(m[1] * z) >= 2: before = clip(after + (m[0] - m[1]) * z); bas += 1
    O += [before, after]
json.dump({'n': len(ids), 'ev': O}, open(D + 'lignes.json', 'w'), separators=(',', ':')); print(len(ids), 'positions,', len(miss), 'sans mesure,', bas, 'coups sous le meilleur')
