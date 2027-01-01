"""Le banc : 200 erreurs figées, coupées par partie. 140 pour travailler, 60 scellées. La vérité vient de Stockfish, jamais d'un texte."""
import sys,json,random,chess,chess.engine,numpy as np,collections
from copie import coups,MAIA,MOI
F=json.load(open(sys.argv[1])); D=json.load(open('../../app/src/data/coach.json')); vu={k.split('|')[0].split(' ')[0] for k in D}
wp=lambda cp:float(100/(1+np.exp(-0.00368208*cp))); random.seed(20270101)
P=collections.defaultdict(list)
for f in F:
    if f['fen'].split(' ')[0] in vu or f['played']['wp_before']-f['played']['wp_after']<12 or f['played']['wp_before']<25: continue
    P[f['phase']].append(f)
print({k:len(v) for k,v in P.items()}); Q={'ouverture':70,'milieu de partie':90,'finale':40}; out=[]; jeux=collections.Counter()
with chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish') as e:
    e.configure({'Threads':1,'Hash':256})
    for ph,n in Q.items():
        L=P[ph][:]; random.shuffle(L); k=0
        for f in L:
            if k>=n: break
            if jeux[f['game']]>=2: continue
            b=chess.Board(f['fen']); me=b.turn; pl=b.parse_san(f['played']['san']); be=chess.Move.from_uci(f['best']['uci'])
            def ev(m,d=18): i=e.analyse(b,chess.engine.Limit(depth=d),root_moves=[m]); return wp(i['score'].pov(me).score(mate_score=10000)),[x.uci() for x in i.get('pv',[])[:10]]
            w0,l0=ev(be); w1,l1=ev(pl)
            if w0-w1<10: continue
            A=dict(coups(MAIA,b)); M=dict(coups(MOI,b)); C=[]
            for m in sorted(A,key=lambda m:-(A[m]+M[m]))[:9]:
                if m in(pl,be): continue
                w,l=ev(m); C.append(dict(c=b.san(m),uci=m.uci(),maia=round(A[m],3),moi=round(M[m],3),perte=round(w0-w,1),suite=l))
            ok=[c for c in C if c['perte']<=5][:2]; ko=[c for c in C if c['perte']>=12][:3]
            if len(ko)<2: continue
            opt=[dict(c=b.san(be),uci=be.uci(),perte=0.0,ok=1,suite=l0)]+[dict(c,ok=1) for c in ok]+[dict(c,ok=0) for c in ko]; random.shuffle(opt)
            out.append(dict(id=f['id'],game=f['game'],fen=f['fen'],phase=ph,theme=f['theme'],joue=b.san(pl),joueU=pl.uci(),bon=b.san(be),bonU=be.uci(),avant=round(w0,1),apres=round(w1,1),punition=l1,pMoi=round(M[pl],3),pMaia=round(A[pl],3),opt=opt)); jeux[f['game']]+=1; k+=1
            if len(out)%20==0: print(len(out),flush=True); json.dump(out,open('/tmp/banc.json','w'),ensure_ascii=False)
G=sorted({x['game'] for x in out}); random.shuffle(G); S=set(); n=0
for g in G:
    if n>=60: break
    S.add(g); n+=sum(x['game']==g for x in out)
json.dump([x for x in out if x['game'] not in S],open('banc/travail.json','w'),ensure_ascii=False,indent=1); json.dump([x for x in out if x['game'] in S],open('banc/scelle.json','w'),ensure_ascii=False,indent=1)
print('fini',len(out),'dont scellées',n)
