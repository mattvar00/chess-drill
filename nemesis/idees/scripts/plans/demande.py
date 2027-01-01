"""Occasions ou seul un type de geste garde la valeur (tout le reste perd >= 3 pts) : trouve ou non, moi contre adversaires."""
import json,chess,collections,sys,math
from plan import P,typ
def occ():
    D=json.load(open('tout.json'));O=[]
    for g,L in D.items():
        b=chess.Board();N={x['i']:x for x in L}
        for i,s in enumerate(P[g]['coups'].split()[:52]):
            x=N.get(i)
            if x and len(x['T'])>1:
                best=x['T'][0][1];G=[(typ(b,chess.Move.from_uci(u)),u,w) for u,w in x['T']];t=G[0][0];autre=[w for k,u,w in G if k!=t]
                # rien d'autre a moins de 3 pts ; si les 6 sont du meme type on garde
                if best-max(autre,default=0)>=3:
                    m=chess.Move.from_uci(x['u']);val=dict(x['T']).get(x['u']);p=max(0,best-val) if val is not None else max(best-x['T'][-1][1],x['a']-x['z'])
                    O.append(dict(g=g,i=i,moi=x['moi'],t=t,j=typ(b,m),u=x['u'],bon=[u for k,u,w in G if k==t and best-w<=2.5],best=best,perte=p,ok=p<=2.5,fen=b.fen(),T=x['T']))
            b.push_san(s)
    return O
if __name__=='__main__':
    O=occ();print(len(O),'occasions',len({o['g'] for o in O}),'parties')
    for side in(1,0):
        X=[o for o in O if o['moi']==side];print('moi' if side else 'adv',len(X),'trouve %.0f%%'%(100*sum(o['ok'] for o in X)/len(X)),'perte moy %.1f'%(sum(o['perte'] for o in X)/len(X)))
    print('%-28s moi: n trouve%% pertes-lentes(2.5-8) parties perte | adv: n trouve%% lentes | z'%'type')
    for t in sorted({o['t'] for o in O},key=lambda t:-sum(o['moi'] and not o['ok'] for o in O if o['t']==t)):
        r=[]
        for side in(1,0):
            X=[o for o in O if o['t']==t and o['moi']==side];M=[o for o in X if not o['ok']];l=[o for o in M if o['perte']<8];r.append((len(X),sum(o['ok'] for o in X),len(l),len({o['g'] for o in M}),sum(o['perte'] for o in M)))
        (n,k,l,pa,pe),(N,K,L2,_,_)=r;q=(k+K)/max(1,n+N);z=(K/N-k/n)/math.sqrt(q*(1-q)*(1/n+1/N)) if n and N and 0<q<1 else 0
        print('%-28s %4d %3d%% %4d %4d %5.0f | %4d %3d%% %4d | %.1f'%(t,n,100*k/max(1,n),l,pa,pe,N,100*K/max(1,N),L2,z))
