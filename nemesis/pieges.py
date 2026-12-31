"""Cherche les pièges : des positions où mes adversaires m'amènent vraiment, par de bons coups, et où MOI je me trompe.
Arbre exploré du plus probable au moins probable. À mes tours, ma copie dit ce que je joue ; aux siens, Maia et mes vraies parties disent
ce qu'on me joue, Stockfish garde les bons coups.
    python pieges.py d/ w 3000        (camp, puis nombre de positions à explorer)"""
import os,sys,json,math,heapq,subprocess,chess,numpy as np,torch,time,warnings; warnings.filterwarnings('ignore')
from collections import defaultdict,Counter
from ox import Ox; from parties import tok,hist8,idx as mi
torch.set_num_threads(1)
D=sys.argv[1].rstrip('/')+'/'; col=sys.argv[2]; BUDGET=int(sys.argv[3]); SF=os.environ.get('STOCKFISH','/usr/games/stockfish'); ME=chess.WHITE if col=='w' else chess.BLACK
G=json.load(open(D+'parties.json')); ELO=G[-1]['elo']; FORCE=3.5   # il ne me fait jamais de cadeau : ses coups valent le meilleur, à ce nombre de points de chances près (demandé le 31 décembre 2026)
base=Ox(); twin=Ox(); [twin.P[a].data.copy_(b) for a,b in torch.load(D+'moi.pt').items()]
# ce qu'on me joue vraiment, et ce que je joue, par position
real=defaultdict(Counter)
for g in G:
    if g['w']!=(ME==chess.WHITE): continue
    b=chess.Board()
    for s in g['sans'][:28]:
        try: m=b.parse_san(s)
        except Exception: break
        real[b.epd()][m.uci()]+=1; b.push(m)
class E:
    def __init__(s): s.p=subprocess.Popen([SF],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1); s.w('setoption name Hash value 256')
    def w(s,x): s.p.stdin.write(x+'\n')
    def go(s,b,n,nodes,only=None):
        s.w(f'setoption name MultiPV value {n}'); s.w('position fen '+b.fen()); s.w(f'go nodes {nodes}'+(' searchmoves '+' '.join(only) if only else '')); R={}
        for l in s.p.stdout:
            if l.startswith('bestmove'): break
            t=l.split()
            if 'multipv' in t and 'score' in t and 'upperbound' not in t and 'lowerbound' not in t:
                a=t.index('score'); c=int(t[a+2]); mt=t[a+1]=='mate'; c=(1500 if c>0 else -1500) if mt else c; pv=t[t.index('pv')+1:]; R[pv[0]]=(50+50*(2/(1+math.exp(-.00368208*max(-1500,min(1500,c))))-1),pv,c)
        return R
def probs(net,b,h,off=150):
    x=torch.from_numpy(hist8(h)[None].astype(np.float32)); e=torch.tensor([ELO+off])
    with torch.no_grad(): L=net(x,e,e,('logits_move',))[0][0].numpy()
    ms=list(b.legal_moves); v=np.array([L[mi(m,not b.turn)] for m in ms]); v=np.exp(v-v.max()); v/=v.sum(); return {m.uci():float(p) for m,p in zip(ms,v)}
def mix(pm,c,w=6):   # mes parties d'abord quand elles sont nombreuses, le modèle sinon
    n=sum(c.values()); return {u:(w*p+c.get(u,0))/(w+n) for u,p in pm.items()}
eng=E(); q=[(-1.,0,(),1.,1.)]; seen=set(); tr=[]; n=0; t0=time.time(); tie=0
while q and n<BUDGET:
    pr,_,path,me,opp=heapq.heappop(q); b=chess.Board(); h=[tok(b)]
    for u in path: b.push_uci(u); h.append(tok(b))
    k=b.epd()
    if k in seen or b.is_game_over() or b.legal_moves.count()<2: continue
    seen.add(k); n+=1; ply=len(path); c=real.get(k,Counter())
    if b.turn==ME:
        P=mix(probs(twin,b,h),c,10); C=[u for u,p in sorted(P.items(),key=lambda x:-x[1])[:6] if p>=.08]
        R0=eng.go(b,1,50000); best=next(iter(R0)); R=eng.go(b,len(set(C+[best])),30000*len(set(C+[best])),list(set(C+[best]))); top=max(v[0] for v in R.values())
        for u in C:
            if u not in R: continue
            loss=top-R[u][0]
            if loss>=7 and ply>=6 and 25<=top<=92 and P[u]>=.12: tr.append(dict(path=list(path),bad=u,p=P[u],loss=loss,top=top,me=me,opp=opp,seen=sum(c.values()),did=c.get(u,0),s=me*opp**.5*P[u]*loss))
            if loss<9 and ply<25: tie+=1; heapq.heappush(q,(-(me*P[u]*opp**.6),tie,path+(u,),me*P[u],opp))
    else:
        P=mix(probs(base,b,h),c,8); C=[u for u,p in P.items() if p>=(.03 if ply<4 else .07)][:7]
        if not C: continue
        R0=eng.go(b,1,50000); best=next(iter(R0)); K=list(set(C+[best])); R=eng.go(b,len(K),30000*len(K),K); top=max(v[0] for v in R.values())
        for u in C:
            if u in R and top-R[u][0]<=FORCE: tie+=1; heapq.heappush(q,(-(me*(opp*P[u])**.6),tie,path+(u,),me,opp*P[u]))
    if n%250==0: print(col,n,'file',len(q),'pièges',len(tr),int(time.time()-t0),'s',flush=True); json.dump(tr,open(D+f'brut_{col}.json','w'))
# relecture profonde des meilleurs, un piège par position : le bon coup et le mien sont joués, puis relus à effort égal
def after(b,u):
    c=b.copy(stack=False); c.push_uci(u)
    if c.is_game_over(): return (100. if c.is_checkmate() else 50.),[u]
    v,pv,_=max(eng.go(c,1,2000000).values(),key=lambda x:x[0]); return 100-v,[u]+pv
tr.sort(key=lambda t:-t['s']); out=[]; done=set()
for t in tr[:160]:
    b=chess.Board(); [b.push_uci(u) for u in t['path']]; k=b.epd()
    if k in done: continue
    done.add(k); R=eng.go(b,3,1500000); best=next(iter(R)); top3=max(v[0] for v in R.values()); good=[u for u,v in R.items() if top3-v[0]<=3]
    if t['bad'] in good: continue
    top,bestpv=after(b,best); w,pv=after(b,t['bad'])
    if top-w<8: continue
    t.update(loss=round(top-w,1),top=round(top,1),best=best,bestpv=bestpv[:8],pv=pv[:8],good=good)
    b2=chess.Board(); t['sans']=[]; h=[tok(b2)]
    for u in t['path']: m=chess.Move.from_uci(u); t['sans'].append(b2.san(m)); b2.push(m); h.append(tok(b2))
    t['badsan']=b2.san(chess.Move.from_uci(t['bad'])); t['bestsan']=b2.san(chess.Move.from_uci(best)); t['base']=probs(base,b2,h)[t['bad']]; t['col']=col; t['s']=t['me']*t['opp']**.5*t['p']*t['loss']; out.append(t)
out.sort(key=lambda t:-t['s']); json.dump(out,open(D+f'pieges_{col}.json','w'),indent=0); print(col,'fini',len(out),int(time.time()-t0),'s')
