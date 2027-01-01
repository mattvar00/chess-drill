"""Toutes les erreurs (moi et adversaires), coups 6 a 30, rapides. Stockfish relit chaque position."""
import logging;logging.disable(50)
import json,sys,math,os,time
from multiprocessing import Pool
import chess,chess.engine
SEUIL=8
wp=lambda c:100/(1+math.exp(-.00368208*max(-1500,min(1500,c))))
def init():
    global E; E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); E.configure({'Threads':1,'Hash':64})
def an(b,me,n,nodes):
    r=E.analyse(b,chess.engine.Limit(nodes=nodes),multipv=n)
    return [dict(m=i['pv'][0].uci(),w=round(wp(i['score'].pov(me).score(mate_score=3000)),1),pv=[x.uci() for x in i['pv'][:10]]) for i in r if i.get('pv')]
def job(x):
    b=chess.Board(x['fen']);me=b.turn;m=chess.Move.from_uci(x['uci'])
    x['top']=an(b,me,3,250000)
    c=b.copy();c.push(m)
    if c.is_game_over(): return None
    x['rep']=an(c,me,1,150000)
    x['loss2']=round(x['top'][0]['w']-x['rep'][0]['w'],1)
    if not b.is_check():
        n=b.copy();n.push(chess.Move.null())
        if n.is_valid(): x['menace']=an(n,me,1,80000)
    return x
if __name__=='__main__':
    P=[p for p in json.load(open('/home/user/w/data/parties.json')) if p['cadence']=='rapid'];J=[]
    for p in P:
        b=chess.Board();w=p['chances'];S=p['coups'].split();white=p['couleur']=='blancs'
        for i,s in enumerate(S):
            m=b.parse_san(s);n=i//2+1
            if 7<=n<=26 and i+1<len(w) and w[i] is not None and w[i+1] is not None:
                sg=1 if b.turn else -1;l=(w[i]-w[i+1])*sg;wb=w[i] if b.turn else 100-w[i]
                if l>=SEUIL: J.append(dict(g=p['id'],date=p['date'],ply=i,n=n,moi=b.turn==white,fen=b.fen(),uci=m.uci(),san=b.san(m),last=b.peek().uci() if b.move_stack else None,avant=round(wb,1),loss=round(l,1),opp=p['adversaire'],ouv=p['ouverture'],res=p['resultat'],
                    cadeau=round(((w[i-1]-w[i])*(-sg)) if i and w[i-1] is not None else 0,1)))
            b.push(m)
    print(len(J),sum(x['moi'] for x in J),flush=True)
    J=[x for x in J if x['moi']==(sys.argv[1]=='moi')]
    t=time.time();out=[]
    with Pool(4,init) as q:
        for k,x in enumerate(q.imap_unordered(job,J,4)):
            if x: out.append(x)
            if k%200==0: print(k,round(time.time()-t),flush=True)
    json.dump(out,open('/home/user/w/out/'+sys.argv[1]+'.json','w'));print('fini',len(out),round(time.time()-t))
