"""Les cas confirmes par idee. Sortie : out/cas.json"""
import json,sys,chess;sys.path.insert(0,'/home/user/w')
import causal
from causal import *
NOM={'F':'Ton fou laissé à son cavalier','G':'Ta pièce gardait quelque chose','P':'Le pion central qui chasse','D':'Ta dame sort, il gagne un temps','C':'Tu pousses au centre, il prend'}
def pousse(x):
    if x['perte']<8 or not x['sans']:return False
    b=chess.Board(x['fen']);m=chess.Move.from_uci(x['uci'])
    if b.is_capture(m) or b.piece_type_at(m.from_square)!=1 or not 2<=chess.square_file(m.to_square)<=4:return False
    pv=x['R'][0]['pv'];return any(chess.Move.from_uci(u).to_square==m.to_square for u in pv[:1]) and x['sans']['w']-x['R'][0]['w']>=.5*x['perte']
def cas(k,L):
    if k=='C':return [x for x in L if any(i.startswith('3b') for i in x['I']) and pousse(x)]
    return [x for x in L if any(i.startswith(T[k]) for i in x['I']) and juge(k,x)[0]]
def table(f):
    L=json.load(open(f));return {k:cas(k,L) for k in NOM}
if __name__=='__main__':
    A=table('out/prof.json')
    try:B=table('out/profadv.json')
    except Exception:B=None
    seen=set();O=[]
    for k in NOM:
        print(k,NOM[k],'| cas',len(A[k]),'parties',len({x['g'] for x in A[k]}),'| perdu par partie %.2f'%(sum(x['perte'] for x in A[k])/488),'| adversaires',len(B[k]) if B else '?','| dates',min(x['date'] for x in A[k])[:10],max(x['date'] for x in A[k])[:10],'| score',sum({'gagnée':1,'nulle':.5}.get(x['res'],0) for x in A[k])/len(A[k]))
        for x in A[k]:
            b=chess.Board(x['fen']);c=b.copy();c.push_uci(x['uci']);O.append(dict(idee=k,nom=NOM[k],partie=x['g'],date=x['date'],adversaire=x['opp'],coup=x['n'],fen=x['fen'],joue=x['san'],bon=b.san(chess.Move.from_uci(x['D'][0]['pv'][0])),perte=x['perte'],avant=x['D'][0]['w'],punition=li(c,x['R'][0]['pv']),suite_bon=li(b,x['D'][0]['pv'])))
    json.dump(O,open('out/cas.json','w'),ensure_ascii=False,indent=1);S={(o['partie'],o['coup']) for o in O};print(len(O),'cas',len(S),'erreurs distinctes',len({o['partie'] for o in O}),'parties')
