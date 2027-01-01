"""Relecture profonde et essai causal : sans la reponse qui punit, le coup tient-il ?"""
import logging;logging.disable(50)
import sys,json,math,chess,chess.engine,time;sys.path.insert(0,'/home/user/w')
from multiprocessing import Pool
from cls import load
from idees import ideas
K=('3b','4 poussee centrale manquee','5 ','6 ','14a','21 ')
wp=lambda c:100/(1+math.exp(-.00368208*max(-1500,min(1500,c))))
def init():
    global E;E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');E.configure({'Threads':1,'Hash':128})
def an(b,me,nodes,n=1,root=None):
    r=E.analyse(b,chess.engine.Limit(nodes=nodes),multipv=n,**({'root_moves':root} if root else {}))
    return [dict(w=round(wp(i['score'].pov(me).score(mate_score=3000)),1),pv=[u.uci() for u in i['pv'][:12]]) for i in r if i.get('pv')]
def job(x):
    b=chess.Board(x['fen']);me=b.turn;m=chess.Move.from_uci(x['uci']);x['D']=an(b,me,500000,2);c=b.copy();c.push(m);x['R']=an(c,me,400000)
    rep=chess.Move.from_uci(x['R'][0]['pv'][0]);o=[q for q in c.legal_moves if q!=rep];x['sans']=an(c,me,250000,1,o)[0] if o else None
    # le meme coup, un tour plus tard ?
    pv=x['D'][0]['pv']
    if len(pv)>1 and any(i.startswith('3b') for i in x['I']):
        d=b.copy();d.push_uci(pv[0]);d.push_uci(pv[1])
        if m in d.legal_moves:
            t=an(d,me,150000)[0];u=an(d,me,150000,1,[m])[0];x['tard']=round(t['w']-u['w'],1)
    x['perte']=round(x['D'][0]['w']-x['R'][0]['w'],1);return x
if __name__=='__main__':
    L=[]
    for x in load('moi'):
        x['I']=ideas(x)
        x['I']=[i for i in x['I'] if i!='4 poussee centrale manquee sans chasse' and i!='21a ..recul sans etre attaque'];b=chess.Board(x['fen']);q=chess.Move.from_uci(x['top'][0]['m']).from_square
        if '21 recul manque' in x['I'] and not b.attackers(not b.turn,q):x['I'].remove('21 recul manque')
        if any(i.startswith(K) for i in x['I']):L.append(x)
    print(len(L),flush=True);t=time.time();o=[]
    with Pool(4,init) as p:
        for k,x in enumerate(p.imap_unordered(job,L,2)):
            o.append(x)
            if k%40==0:print(k,round(time.time()-t),flush=True)
    json.dump(o,open('out/prof.json','w'));print('fini',round(time.time()-t))
