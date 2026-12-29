"""Les imprécisions, erreurs et gaffes des coups racontés dans les leçons, avec les seuils de l'app (5, 10 et 20 % de chances perdues).
   python3 scripts/lecons/signes.py  →  scripts/lecons/signes.json : {suite de coups : signe}. À relancer si les leçons changent ; build.py le lit."""
import json,os,sys,math,chess,chess.engine
from concurrent.futures import ThreadPoolExecutor
D=os.path.dirname(os.path.abspath(__file__));C=os.environ.get('CACHE','/tmp/signes_cache.json')
L=json.load(open(D+'/../../src/data/lecons.json'));S=set()
for l in L.values():
  for y in l['i']:
    for x in y['s']:S.add(tuple(((x.get('h')or'')+' '+(x.get('m')or'')).split()))
    for p in y['p']:S.add(tuple(p[2].split()))
F={};P=set()
for s in S:
  b=chess.Board();F[()]=b.fen()
  for i,m in enumerate(s):b.push_san(m);F[s[:i+1]]=b.fen();P.add(s[:i+1])
E=json.load(open(C)) if os.path.exists(C) else {}
def calcule(T,noeuds):
  """évalue ces positions, à deux ; `E[position]` = [centipions pour les Blancs, nœuds]"""
  T=sorted({f for f in T if E.get(f,[0,0])[1]<noeuds});print(len(T),'positions à',noeuds,'nœuds',flush=True)
  def part(k):
    e=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');e.configure({'Threads':1,'Hash':128})
    for n,f in enumerate(T[k::2]):
      b=chess.Board(f)
      if b.is_game_over():v=100000 if b.is_checkmate() and b.turn==chess.BLACK else -100000 if b.is_checkmate() else 0
      else:v=e.analyse(b,chess.engine.Limit(nodes=noeuds))['score'].white().score(mate_score=100000)
      E[f]=[v,noeuds]
      if n%100==99:print(k,n+1,flush=True)
      if k==0 and n%100==99:json.dump(dict(E),open(C,'w'))
    e.quit()
  with ThreadPoolExecutor(2) as X:list(X.map(part,(0,1)))
  json.dump(E,open(C,'w'))
W=lambda cp:50+50*(2/(1+math.exp(-.00368208*max(-1000,min(1000,cp))))-1)
def perte(s):a,b=W(E[F[s[:-1]]][0]),W(E[F[s]][0]);return (a-b) if len(s)%2 else (b-a)
# d'abord vite, partout ; puis à fond là où un coup semble coûter
calcule(F.values(),90000);calcule([F[q] for s in P if perte(s)>=3 for q in (s[:-1],s)],400000)
R={}
for s in sorted(P):
  d=perte(s) if E[F[s]][1]>=400000 and E[F[s[:-1]]][1]>=400000 else 0;d=round(d,1);z='??' if d>=20 else '?' if d>=10 else '?!' if d>=5 else ''
  if z:R[' '.join(s)]=[z,d]
json.dump(R,open(D+'/signes.json','w'),ensure_ascii=False,indent=0);print(len(R),'signes');os._exit(0)
