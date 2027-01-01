"""Raison testee : a la fin de l'episode on OFFRE le geste (la piece va sur sa case, gratuitement). On compare a tous les autres coups calmes offerts."""
import logging;logging.disable(50)
import json,sys,chess,chess.engine,statistics as st
from multiprocessing import Pool
from tout import wp
from plan import P,runs
from episodes import episodes
def init():
    global E;E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');E.configure({'Threads':1,'Hash':64})
def val(b,me,n):return wp(E.analyse(b,chess.engine.Limit(nodes=n,depth=40,time=max(1,n/100000)))['score'].pov(me).score(mate_score=3000))
def job(e):
    b=chess.Board();S=P[e['g']]['coups'].split();i0=e['tours'][0][0];iz=e['tours'][-1][0]
    for s in S[:i0]:b.push_san(s)
    me=b.turn;d=b.copy();d.push_uci(e['tours'][0][1]);e['fen0']=b.fen();e['plan0']=val(d,me,250000)
    e['suite']=' '.join(S[i0:iz+1]);last=b
    for s in S[i0:iz]:b.push_san(s)
    u=chess.Move.from_uci(e['tours'][-1][1]);d=b.copy();d.push(u);e['planz']=val(d,me,250000)
    b.push_san(S[iz]);e['fenz']=b.fen();e['fin']=val(b,me,250000)
    c=b.copy(stack=False);c.turn=me;c.ep_square=None;e['offre']=None
    if b.is_check() or c.was_into_check():return e
    G={}
    for m in c.legal_moves:
        if c.is_capture(m) and m!=u:continue
        k=c.copy();k.push(m)
        if k.is_check():continue
        G[m.uci()]=round(val(k,me,20000)-e['fin'],1)
    if u.uci() in G:
        e['offre']=G.pop(u.uci());V=sorted(G.values());e['autres_med']=st.median(V) if V else 0;e['rang']=sum(v>e['offre'] for v in V)+1;e['n_autres']=len(V)
    return e
if __name__=='__main__':
    N=int(sys.argv[1]);S=float(sys.argv[2]);out=sys.argv[3];T=set(sys.argv[4].split(',')) if len(sys.argv)>4 else None
    X=[e for e in episodes(N,S) if not T or any(f in e['t'] for f in T)];print(len(X),flush=True);O=[]
    with Pool(4,init) as p:
        for k,e in enumerate(p.imap_unordered(job,X)):
            O.append(e)
            if k%20==0:json.dump(O,open(out,'w'))
    json.dump(O,open(out,'w'));print('fini',len(O))
