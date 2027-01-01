"""Un plan : le meme geste (piece + case) reste parmi les bons coups (a 2,5 pts du meilleur) a 3 de mes tours ou plus de suite, sans etre joue."""
import json,chess,collections,sys
P={p['id']:p for p in json.load(open('/home/user/w/data/parties.json')) if p['cadence']=='rapid'}
TOL=2.5;F='abcdefgh'
def rel(q,me):return chess.square_rank(q) if me else 7-chess.square_rank(q)
def typ(b,m):
    me=b.turn;pc=b.piece_type_at(m.from_square);f=chess.square_file(m.to_square);c=b.copy();c.push(m);own=b.pieces(1,me);his=b.pieces(1,not me);on=lambda s,f:any(chess.square_file(q)==f for q in s);K=b.king(me);kf=chess.square_file(K)
    if b.is_castling(m):return 'roque'
    if b.is_capture(m):
        v=b.piece_type_at(m.to_square) or 1
        if pc==1:return 'prise pion'
        return 'echange piece mineure' if pc in(2,3) and v in(2,3) else 'echange lourd' if pc==v else 'prise autre'
    if pc==1:
        hit=[q for q in c.attacks(m.to_square)&c.occupied_co[not me] if c.piece_type_at(q)==1];cav=[q for q in c.attacks(m.to_square)&c.occupied_co[not me] if c.piece_type_at(q)>1]
        z='centre c/d/e' if 2<=f<=4 else 'f' if f==5 else 'aile dame a/b' if f<2 else 'aile roi g/h'
        return 'pion '+z+(' rupture' if hit else ' chasse' if cav else ' avance')
    if pc==4:
        of,t=chess.square_file(m.from_square),f
        if of!=t:
            if not on(own,t) and not on(his,t):return 'tour colonne ouverte'
            if not on(own,t):return 'tour colonne semi-ouverte'
            return 'tour derriere un pion'
        return 'tour dans la colonne'
    if pc in(2,3):
        home=rel(m.from_square,me)==0;n='cavalier' if pc==2 else 'fou'
        if home:return n+' : sortir'
        if pc==2 and rel(m.to_square,me)>=4:
            prot=any(b.piece_type_at(q)==1 for q in c.attackers(me,m.to_square));fr=[q for q in his if abs(chess.square_file(q)-f)==1 and ((chess.square_rank(q)>chess.square_rank(m.to_square)) if me else (chess.square_rank(q)<chess.square_rank(m.to_square)))]
            return 'cavalier avant-poste' if prot and not fr else 'cavalier en avant'
        return n+(' recul/transfert' if rel(m.to_square,me)<=rel(m.from_square,me) else ' actif')
    if pc==5:return 'dame'
    return 'roi'
def geste(b,m):return '%s%s'%(chess.piece_symbol(b.piece_type_at(m.from_square)),chess.square_name(m.to_square))
def runs():
    D=json.load(open('tout.json'));R=[]
    for g,L in D.items():
        b=chess.Board();B={}
        S=P[g]['coups'].split();need={x['i'] for x in L}
        for i,s in enumerate(S[:52]):
            if i in need:B[i]=b.copy(stack=False)
            b.push_san(s)
        for side in(True,False):
            X=[x for x in L if x['moi']==side];open_={}
            for j,x in enumerate(X):
                bb=B[x['i']];best=x['T'][0][1];G={}
                for u,w in x['T']:
                    if best-w<=TOL:
                        m=chess.Move.from_uci(u);G.setdefault(geste(bb,m),(u,w))
                if len(G)>=6:G={}        # tout se vaut : pas de question
                mine=geste(bb,chess.Move.from_uci(x['u']));cont=j>0 and X[j-1]['i']==x['i']-2
                new={}
                for k,(u,w) in G.items():
                    r=open_.get(k) if cont else None
                    if not r:r=dict(g=g,moi=side,k=k,t=typ(bb,chess.Move.from_uci(u)),i0=x['i'],tours=[],joue=False);R.append(r)
                    r['tours'].append((x['i'],u,w,best,x['u'],x['a'],x['z']))
                    if mine==k:r['joue']=True
                    else:new[k]=r
                open_=new
    return R,B
if __name__=='__main__':
    R,_=runs();N=int(sys.argv[1]) if len(sys.argv)>1 else 3
    print('parties',len({r['g'] for r in R}),'suites',len(R))
    t=collections.defaultdict(lambda:[[0,0,0,0],[0,0,0,0]])
    for r in R:
        a=t[r['t']][0 if r['moi'] else 1];a[0]+=1;n=len(r['tours']);a[1]+=r['joue']
        if not r['joue'] and n>=N:a[2]+=1;a[3]+=sum(max(0,q[5]-q[6]) for q in r['tours'])
    print('%-30s %s'%('type','moi: occasions joue%  manques>=N perte | adv'))
    for k,(a,b) in sorted(t.items(),key=lambda z:-z[1][0][2]):
        print('%-30s %5d %3d%% %4d %5.0f | %5d %3d%% %4d %5.0f'%(k,a[0],100*a[1]/max(1,a[0]),a[2],a[3],b[0],100*b[1]/max(1,b[0]),b[2],b[3]))
