"""Le coach parle là où un joueur de 1900 se trompe.
Pour chaque position du cours où c'est à moi : Maia (1900) donne les coups qu'un humain joue, Stockfish mesure ce que chacun coûte.
Garde le réflexe quand il est joué au moins une fois sur cinq et qu'il perd 6 points de chances ou plus. Écrit src/data/reflexes.json :
carte → [coup, part des joueurs sur 10, sa réponse, ce qui arrive].
Entrée : les fichiers de mesure (positions jugées) passés en arguments."""
import json, sys, chess
V = {1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 0}
def mat(b, me): return sum((1 if p.color == me else -1) * V[p.piece_type] for p in b.piece_map().values())
def reason(fen, pv, good, c, s):
    b = chess.Board(fen); me = b.turn; m0 = mat(b, me)
    if s <= -2900: return 'tu te fais mater'
    last = 0
    for i, u in enumerate(pv):   # le compte se fait hors échange : une prise encore reprenable au bout de la suite ne compte pas
        mv = chess.Move.from_uci(u); cap = b.is_capture(mv); b.push(mv)
        if not cap or (i == len(pv) - 1 and not any(m.to_square == mv.to_square for m in b.legal_moves)): last = mat(b, me) - m0
    end = last
    if end <= -8: return 'tu perds ta dame'
    if end <= -5: return 'tu perds une tour'
    if end == -3 or end == -4: return 'tu perds une pièce'
    if end == -2 and s < c - 150: return 'tu perds du matériel'
    if end == -1 and s < c - 60: return 'tu perds un pion'
    if s <= -120: return "c'est lui qui prend l'avantage"
    if s <= -40: return "c'est lui qui est un peu mieux"
    if s < 60: return "ton avantage disparaît" if c >= 60 else "tout redevient égal"
    return "tu perds une bonne part de ton avantage"
O = {}
for f in sys.argv[1:]: O.update(json.load(open(f)))
T = json.load(open('src/data/trunk.json')); R = {}
for c in T['cards']:
    k = ' '.join(c['fen'].split(' ')[:4]); r = O.get(k)
    if not r or 'alt' not in r: continue
    u, p, loss, ev, s, _, pv = r['alt']
    if u == c['uci'] or u in c.get('ok', []): continue
    b = chess.Board(c['fen']); san = b.san(chess.Move.from_uci(u)); b.push_uci(u)
    if len(pv) < 2: continue
    R[c['id']] = [san, max(2, round(p * 10)), b.san(chess.Move.from_uci(pv[1])), "c'est mat" if b.san(chess.Move.from_uci(pv[1])).endswith('#') else reason(c['fen'], pv, c['uci'], ev, s), u]
json.dump(R, open('src/data/reflexes.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(R), 'réflexes sur', len(T['cards']), 'cartes')
