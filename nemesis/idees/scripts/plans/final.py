"""Derniere verif : 1,2 M noeuds sur le plan et sur mon coup ; materiel apres 6 demi-coups (un plan n'est pas une piece gagnee) ; echange offert pour les dames."""
import json,sys,chess,chess.engine
from multiprocessing import Pool
from tout import wp
from tri import charge
from plan import P
import offert
V={1:1,2:3,3:3,4:5,5:9,6:0}
def mat(b,me):return sum(V[p.piece_type]*(1 if p.color==me else -1) for p in b.piece_map().values())
def famille(e):
    b=chess.Board(e['fen0']);u=chess.Move.from_uci(e['tours'][0][1]);t=e['t'];me=b.turn;r=chess.square_rank(u.to_square);f=chess.square_file(u.to_square);rr=r if me else 7-r
    if t.startswith('pion aile dame'):return 'A'
    if t=='pion centre c/d/e avance':return 'B'
    if t=='cavalier recul/transfert':return 'C'
    if t.startswith('tour') and 'colonne o' in t or t in('tour colonne semi-ouverte','tour derriere un pion'):return 'D' if not b.attackers(not me,u.from_square) else None
    if t.startswith('cavalier') and 2<=f<=5 and rr in(3,4) and 'sortir' not in t:return 'E'
    if t=='echange lourd' and b.piece_type_at(u.from_square)==5:return 'F'
def suite(b,n):
    i=offert.E.analyse(b,chess.engine.Limit(nodes=n));return i['score'].pov(b.turn),i['pv']
def job(e):
    b=chess.Board(e['fen0']);me=b.turn;m0=mat(b,me);u=chess.Move.from_uci(e['tours'][0][1]);j=chess.Move.from_uci(e['tours'][0][4]);r={}
    for k,m in(('plan',u),('joue',j)):
        c=b.copy();san=c.san(m);c.push(m);i=offert.E.analyse(c,chess.engine.Limit(nodes=1200000));w=wp(i['score'].pov(me).score(mate_score=3000));s=[san];d=c.copy()
        for q in i['pv'][:7]:s.append(d.san(q));d.push(q)
        r[k]=dict(w=round(w,1),pv=' '.join(s),dm=mat(d,me)-m0)
    if e['F']=='F':
        c=b.copy(stack=False);c.push(j)
        for s in list(c.pieces(5,True))+list(c.pieces(5,False)):c.remove_piece_at(s)
        r['sans_dames']=round(offert.val(c,me,400000),1) if not c.was_into_check() and c.is_valid() else None
    e['r']=r;e.pop('o',None);return e
if __name__=='__main__':
    X=[]
    for e in charge():
        e['F']=famille(e)
        if e['F'] and (e['v']=='ok' or e['F']=='F'):X.append(e)
    print(len(X),flush=True);O=[]
    with Pool(4,offert.init) as p:
        for k,e in enumerate(p.imap_unordered(job,X)):
            O.append(e)
            if k%10==0:print(k,flush=True);json.dump(O,open('final.json','w'))
    json.dump(O,open('final.json','w'));print('fini')
