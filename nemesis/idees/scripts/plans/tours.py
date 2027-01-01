import chess,chess.engine,json
from multiprocessing import Pool
from demande import occ
from tout import wp
from plan import P
def f(o):
    b=chess.Board(o['fen']);me=b.turn;E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');E.configure({'Hash':64})
    def v(c,n,**k):return E.analyse(c,chess.engine.Limit(nodes=n),**k)
    R=v(b,1500000,multipv=5);T=[(b.san(r['pv'][0]),round(wp(r['score'].pov(me).score(mate_score=3000)))) for r in R]
    u=chess.Move.from_uci(o['bon'][0]);w=[]
    for m in(u,chess.Move.from_uci(o['u'])):
        c=b.copy();c.push(m);r=v(c,700000);w.append(wp(r['score'].pov(me).score(mate_score=3000)));pv=r['pv'];d=c.copy();s=[b.san(m)]
        for q in pv[:6]:s.append(d.san(q));d.push(q)
        w.append(' '.join(s))
    n=b.copy(stack=False);n.turn=not me;n.ep_square=None;th=None
    if not b.is_check():r=v(n,500000);th=(n.san(r['pv'][0]),round(wp(r['score'].pov(me).score(mate_score=3000))))
    E.quit();att=[chess.piece_symbol(b.piece_type_at(q))+chess.square_name(q) for q in chess.SquareSet(b.occupied_co[me]) if b.piece_type_at(q)!=6 and b.attackers(not me,q) and not b.attackers(me,q)]
    return f"{o['g']} c{o['i']//2+1} {'B' if me else 'N'} perte {w[0]-w[2]:.1f} ({w[0]:.0f}) T {T} | {w[1]} | {w[3]} | menace si je passe {th} | nonprotege attaque {att} | {P[o['g']]['ouverture']} | {b.board_fen()}"
if __name__=='__main__':
    X=[o for o in occ() if o['moi'] and not o['ok'] and o['t'] in('tour colonne ouverte','tour colonne semi-ouverte','tour derriere un pion') and not chess.Board(o['fen']).attackers(chess.Board(o['fen']).turn^True,chess.Move.from_uci(o['bon'][0]).from_square) and chess.square_rank(chess.Move.from_uci(o['bon'][0]).from_square) in(0,7) and chess.square_rank(chess.Move.from_uci(o['bon'][0]).to_square) in(0,7)];print(len(X),flush=True)
    with Pool(4) as p:
        for l in p.imap_unordered(f,X):print(l,flush=True)
