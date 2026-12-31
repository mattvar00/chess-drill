"""Les positions tranquilles du mode Erreurs : des moments de mes parties où il n'y avait rien à craindre, et où six coups au moins se valent.
Mêlées aux pièges, elles obligent à regarder si la position demande de s'arrêter. Mesuré le 31 décembre 2026 : l'erreur qui me coûte
une partie est jouée en 9 secondes (médiane), deux fois sur trois sur un coup sans prise ni échec.
    python3 calmes.py parties.json ../app/src/data/calmes.json   (parties.json : branche `donnees`)"""
import json, math, os, random, sys
import chess, chess.engine

NB, PERTE, MINI = 100, 8, 6   # positions gardées ; points de chances perdus au plus ; coups qui conviennent au moins
liste = lambda v: v if isinstance(v, list) else json.loads(v)
chances = lambda s: 100 / (1 + math.exp(-0.00368208 * max(-1000, min(1000, s))))

def candidats(P):
    for p in P:
        if p['cadenceExacte'] != '600' or not p['chances']: continue
        w, S = p['couleur'] == 'blancs', p['coups'].split(); C = [c if c is None or w else 100 - c for c in liste(p['chances'])]
        for i in range(20, min(70, len(S) - 2, len(C) - 2)):
            if (i % 2 == 0) != w or None in C[i - 1:i + 2]: continue
            if 35 <= C[i] <= 70 and C[i] - C[i + 1] <= 3 and abs(C[i] - C[i - 1]) <= 6 and not any(x in S[i] + S[i - 1] for x in 'x+#='): yield p, i, S, w

def main(src, out):
    par = {}
    for c in candidats(json.load(open(src))): par.setdefault(c[0]['id'], []).append(c)
    random.seed(7); L = [random.choice(x) for x in par.values()]; random.shuffle(L); R = []
    with chess.engine.SimpleEngine.popen_uci(os.environ.get('STOCKFISH', '/usr/games/stockfish')) as e:
        e.configure({"Threads": max(1, (os.cpu_count() or 2) - 1), "Hash": 128})
        for p, i, S, w in L:
            if len(R) >= NB: break
            b = chess.Board(); [b.push_san(s) for s in S[:i - 1]]; avant = b.fen(); b.push_san(S[i - 1])
            V = [(chances(x['score'].pov(b.turn).score(mate_score=1000)), x['pv'][0]) for x in e.analyse(b, chess.engine.Limit(depth=12, time=2.5), multipv=40)]
            bons = [m.uci() for v, m in V if V[0][0] - v < PERTE]; joue = b.parse_san(S[i]).uci()
            if len(bons) >= MINI and joue in bons: R.append(dict(g=p['id'], i=i, opp=p['adversaire'], w=int(w), avant=avant, il=S[i - 1], fen=b.fen(), moi=S[i], best=b.san(V[0][1]), wp=round(V[0][0]), ok=bons, autres=len(V) - len(bons)))
    open(out, 'w').write('[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in R) + '\n]\n'); print(len(R), 'positions tranquilles sur', len(L))

if __name__ == '__main__': main(*sys.argv[1:3])
