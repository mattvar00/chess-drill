import json,chess,chess.engine,math
from multiprocessing import Pool
E=[('G','189048417982','r2qk2r/p2bbppp/2p2n2/3p4/3N4/8/PPP1QPPP/RNB1R1K1 b kq - 1 11','O-O','c5','Qxe7 Qxe7 Rxe7'),
('G','191407924404','3rr1k1/pp3pbp/1qn2np1/3p4/3P4/2B1NBP1/PP3P1P/R1Q1R1K1 b - - 0 19','Ne4','Nxd4','Nxd5 Rxd5 Bxe4'),
('F','190744540696','rn3rk1/1pq2ppp/2pbpn2/p2pN3/3P2b1/2PBP1B1/PPQN1PPP/R3K2R b KQ - 3 10','Nbd7','Bh5','Nxg4 Nxg4 Bxh7+'),
('F','188901452402','r1bq1rk1/ppp2pbp/n5p1/3P4/2n5/P1N1BN2/1P3PPP/RB1Q1RK1 w - - 1 14','Qb3','Bd4','Nxe3 fxe3'),
('D','190533444944','r4rk1/pp2q1pp/2p1b3/3pPp2/3Pn3/2N3P1/PP2P1BP/R2Q1RK1 w - - 1 14','Qb3','e3','Nd2 Qc2 Nxf1'),
('D','190740012336','r1b2rk1/2q3pp/p1nb1p2/1ppN4/8/P2P1N2/1PPB1PPP/R2QR1K1 b - - 0 14','Qd7','Qd8','Nb6 Qb7 Nxa8'),
('C','190184746010','r3kbnr/pp2pppp/n7/3N1b2/3P4/8/PP2PPPP/R1B1KBNR w KQkq - 1 8','e4','e3','Bxe4'),
('C','189042175726','r3r1k1/1bpnqpp1/1p1p1n1p/p2P4/2P1PB2/2PB4/P2N2PP/1R1QR1K1 w - - 1 16','e5','Nf3','Nxe5 Bxe5 dxe5')]
wp=lambda c:100/(1+math.exp(-.00368208*max(-1500,min(1500,c))))
P={p['id']:p for p in json.load(open('/home/user/w/data/parties.json'))}
def f(e):
    k,g,fen,mal,bon,pun=e;b=chess.Board(fen);me=b.turn;r=[]
    S=chess.Board();n=(b.fullmove_number-1)*2+(0 if me else 1);M=P[g]['coups'].split()
    for s in M[:n]:S.push_san(s)
    ok=S.board_fen()==b.board_fen() and M[n].strip('+#')==mal
    with chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish') as s:
        for t in('',mal,mal+' '+pun,bon):
            c=b.copy()
            for u in t.split():c.push_san(u)
            i=s.analyse(c,chess.engine.Limit(nodes=4000000));r.append(round(wp(i['score'].pov(me).score(mate_score=3000))))
    return k,g,P[g]['date'][:10],P[g]['adversaire'],P[g]['resultat'],P[g]['url'],ok,mal,bon,'avant/mal/apres punition/bon',r
if __name__=='__main__':
    with Pool(4) as p:
        for x in p.map(f,E,1):print(*x)
