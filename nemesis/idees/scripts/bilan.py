import json,chess
V=json.load(open('refut/verdict.json'));C={(o['partie'],o['coup'],o['idee']):o for o in json.load(open('out/cas.json'))};U={}
T=lambda k,w='cases_true':[(c['partie'],c['coup']) for c in V[k][w]]
def cav(t):
    o=C[(*t,'D')];b=chess.Board(o['fen']);b.push_san(o['joue']);return b.piece_type_at(b.parse_san(o['punition'].split()[0]).from_square)==2
S={'G':T('G'),'F':T('F'),'D':[t for t in T('D') if cav(t)]+[('190494384126',21)],'C':T('C')}
for k,L in S.items():
    for t in L:
        o=C.get((*t,k));print(k,t,'?') if not o else U.setdefault(t,o)
    print(k,len(L),len({t[0] for t in L}))
n=len(U);print('erreurs distinctes (hors 2 C ajoutees)',n,'parties',len({t[0] for t in U}),'perte/partie coups 11-25',sum(o['perte'] for t,o in U.items() if 11<=t[1]<=25)/488,'toutes',sum(o['perte'] for o in U.values())/488,'| but effet par partie',.7*6545/488)
json.dump(S,open('out/gardees.json','w'))
