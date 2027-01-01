import json,re,collections,statistics as S
P=json.load(open('/home/user/w/data/parties.json'));R=[p for p in P if p['cadence']=='rapid']
# perte par coup, coups 11-25, moi / adversaire
def L(p):
    w=p['chances'];o={'moi':[],'adv':[]}
    for i in range(min(len(p['coups'].split()),len(w)-1)):
        n=i//2+1
        if not 11<=n<=25 or w[i] is None or w[i+1] is None: continue
        white=i%2==0;d=(w[i]-w[i+1])*(1 if white else -1);me=white==(p['couleur']=='blancs')
        o['moi' if me else 'adv'].append(max(0,d))
    return o
A=[L(p) for p in R]
for k in('moi','adv'):
    a=[x for g in A for x in g[k]];m=[S.mean(g[k]) for g in A if g[k]];print(k,len(a),round(S.mean(a),2),'par partie',round(S.mean(m),2),'+-',round(S.stdev(m)/len(m)**.5,2),'sd',round(S.stdev(m),2))
def key(s):return re.sub('[+#]','',s)
T=json.load(open('/home/user/mattvar00/chess-drill/app/src/data/nemesis.json'))['traps'];import chess
K={tuple(chess.Board(t['id'][2:]+' - 0 1').fen().split(' ')[:3]) if 0 else tuple(t['id'][2:].split(' ')[:3]):t for t in T}
n=0;gm=set()
for p in R:
    b=chess.Board();w=p['couleur']=='blancs'
    for s in p['coups'].split():
        t=K.get(tuple(b.fen().split(' ')[:3]))
        if t and (b.turn==chess.WHITE)==w: n+=1;gm.add(p['id'])
        b.push_san(s)
print(len(T),'pieges, rencontres',n,'parties',len(gm)); print(collections.Counter(p['couleur'] for p in R))
