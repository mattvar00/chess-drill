"""Chaque tour calme, coups 8 a 25, moi et adversaires : les coups qui valent le meilleur."""
import logging;logging.disable(50)
import json,math,chess,chess.engine,time,sys
from multiprocessing import Pool
wp=lambda c:100/(1+math.exp(-.00368208*max(-1500,min(1500,c))))
def init():
    global E;E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');E.configure({'Threads':1,'Hash':64})
def job(p):
    b=chess.Board();w=p['chances'];out=[];white=p['couleur']=='blancs'
    for i,s in enumerate(p['coups'].split()):
        m=b.parse_san(s);n=i//2+1
        if n>25:break
        if n>=8 and i+1<len(w) and None not in(w[i],w[i+1]) and b.legal_moves.count()>5:
            me=b.turn;a=w[i] if me else 100-w[i];z=w[i+1] if me else 100-w[i+1]
            if 15<=a<=90 and not b.is_check():
                r=E.analyse(b,chess.engine.Limit(nodes=180000),multipv=6);T=[(i2['pv'][0].uci(),round(wp(i2['score'].pov(me).score(mate_score=3000)),1)) for i2 in r if i2.get('pv')]
                out.append(dict(i=i,moi=me==white,u=m.uci(),a=a,z=z,T=T))
        b.push(m)
    return p['id'],out
if __name__=='__main__':
    P=[p for p in json.load(open('/home/user/w/data/parties.json')) if p['cadence']=='rapid'];P.sort(key=lambda p:p['date'],reverse=True)
    if len(sys.argv)>1:P=P[:int(sys.argv[1])]
    t=time.time();O={}
    with Pool(4,init) as q:
        for k,(g,o) in enumerate(q.imap_unordered(job,P)):
            O[g]=o
            if k%20==0:print(k,round(time.time()-t),flush=True);json.dump(O,open('tout.json','w'))
    json.dump(O,open('tout.json','w'));print('fini',sum(map(len,O.values())),round(time.time()-t))
