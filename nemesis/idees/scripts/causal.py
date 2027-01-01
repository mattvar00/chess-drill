import json,sys,collections,chess;sys.path.insert(0,'/home/user/w')
from cls import mat,V
def li(b,pv,n=8):
    c=b.copy();o=[]
    for u in pv[:n]:
        m=chess.Move.from_uci(u);o.append(c.san(m));c.push(m)
    return ' '.join(o)
L=json.load(open('out/prof.json'))
T={'F':'6 son cav','C':'3b','P':'4 poussee centrale manquee','G':'5 ','D':'14a','R':'21 '}
def juge(k,x):
    """vrai si l'essai au moteur confirme la raison"""
    b=chess.Board(x['fen']);me=b.turn;m=chess.Move.from_uci(x['uci']);c=b.copy();c.push(m);r=chess.Move.from_uci(x['R'][0]['pv'][0]);D=x['D'];s=x['sans'];rec=(s['w']-x['R'][0]['w']) if s else 0
    if x['perte']<8:return False,'perte'
    if k=='F':
        ok=c.is_capture(r) and c.piece_type_at(r.from_square)==2 and c.piece_type_at(r.to_square)==3
        if not ok:return False,'autre punition'
        if b.is_capture(m) and r.to_square==m.to_square:return False,'simple reprise'
        return rec>=.5*x['perte'],'rend %.0f/%.0f'%(rec,x['perte'])
    if k=='G':
        ok=c.is_capture(r) and r.to_square in b.attacks(m.from_square) and r.to_square not in c.attacks(m.to_square)
        return ok and rec>=.5*x['perte'],'rend %.0f/%.0f'%(rec,x['perte'])
    if k=='D':
        d=c.copy();d.push(r);ok=m.to_square in d.attacks(r.to_square) and not c.is_capture(r)
        return ok and rec>=.5*x['perte'],'rend %.0f/%.0f'%(rec,x['perte'])
    if k=='C':return True,'plus tard %s'%x.get('tard')
    if k=='P':
        g=D[0]['w']-D[1]['w'] if len(D)>1 else 99;q=chess.Move.from_uci(D[0]['pv'][0]);ok=b.piece_type_at(q.from_square)==1 and not b.is_capture(q);d=b.copy();d.push(q);h=[z for z in d.attacks(q.to_square)&d.occupied_co[not me] if 2<=d.piece_type_at(z)<=5]
        mv=len(D[0]['pv'])>1 and chess.Move.from_uci(D[0]['pv'][1]).from_square in h
        return ok and bool(h) and g>=4,'ecart2 %.0f %s'%(g,'bouge' if mv else 'ignore')
    if k=='R':
        q=chess.Move.from_uci(D[0]['pv'][0]);ok=bool(b.attackers(not me,q.from_square)) and b.piece_type_at(q.from_square) in(2,3) and not b.is_capture(q)
        t=c.is_capture(r) and r.to_square==q.from_square
        return ok and t and rec>=.5*x['perte'],'pris %s'%t
if __name__=='__main__':
    print(len(L))
    for k,p in T.items():
        X=[x for x in L if any(i.startswith(p) for i in x['I'])];O=[(x,*juge(k,x)) for x in X];Y=[o for o in O if o[1]]
        print('\n###',k,p,len(X),'-> confirmes',len(Y),'parties',len({o[0]['g'] for o in Y}))
        if len(sys.argv)>1 and k in sys.argv[1]:
            for x,_,why in sorted(Y,key=lambda o:-o[0]['perte']):
                b=chess.Board(x['fen']);c=b.copy();c.push_uci(x['uci']);print(f"{x['g'][-6:]}:{x['ply']} {'B' if b.turn else 'N'}{x['n']} {x['san']} -{x['perte']:.0f} ({x['D'][0]['w']:.0f}%) {why} | puni {li(c,x['R'][0]['pv'])} | bon {li(b,x['D'][0]['pv'],6)} | {b.board_fen()}")
