"""poser.py verif X | poser.py poser X : prolonge des lignes et écrit la fin (pourquoi, plan, coups du plan).
+id|suite avec {explication}   *nouvelle|mère|titre|intro|suite   id|pourquoi|plan|coups du plan"""
import json,sys,re,chess,chess.engine
from concurrent.futures import ThreadPoolExecutor
A='/home/claude/mattvar00/chess-drill/app/src/data/repertoire.json';R=json.load(open(A));mode,X=sys.argv[1:3]
S=next(s for b in R['blocs'] for s in b['systemes'] if s['id']==X);side=next(b['side'] for b in R['blocs'] if S in b['systemes'])=='w';by={x['id']:x for x in S['branches']};E=[];fins=[];ERR=0
LEN={i:len(x['moves']) for i,x in by.items()}
def ajoute(x,txt):
  g=chess.Board();[g.push_uci(m['uci']) for m in x['moves']]
  for san,t in re.findall(r'(\S+?)(?:\{([^}]*)\})?(?:\s+|$)',txt.strip()):
    k=len(x['moves']);m=g.parse_san(san)
    if g.turn==side:
      if not t:globals().__setitem__('ERR',ERR+1);print('sans explication',x['id'],san)
      x['notes'][str(k)]=f"{k//2+1}{'.' if k%2==0 else '…'}{g.san(m)} : {t}";E.append((x['id'],g.fen(),m.uci()))
    x['moves'].append({'san':g.san(m),'uci':m.uci()});g.push(m)
for raw in open(X+'.txt'):
  l=raw.rstrip('\n')
  if not l.strip():continue
  p=l.split('|')
  if l[0]=='+':
    x=by[p[0][1:]]
    if x.get('fin') :print('déjà prolongée ?',x['id']);continue
    ajoute(x,p[1])
  elif l[0]=='*':
    if p[0][1:] in by:continue
    mm,_,at=p[1].partition('@');m=json.loads(json.dumps(by[mm]));p[1]=mm;n=int(at) if at else LEN[mm];g=chess.Board()
    m.update(id=p[0][1:],titre=p[2],intro=p[3]);m['moves']=m['moves'][:n];m['notes']={k:v for k,v in m['notes'].items() if int(k)<n};m.pop('fin',None);m.pop('marks',None);m.pop('nom',None);m.pop('ok',None);m.pop('plus',None)
    ajoute(m,p[4]);by[m['id']]=m;S['branches'].insert(S['branches'].index(by[p[1]])+1,m)
  else:fins.append(p)

P=[]
for i,w,pn,c in fins:
  x=by[i];g=chess.Board();[g.push_uci(m['uci']) for m in x['moves']]
  if g.turn==side and not g.is_checkmate():
    g.pop()   # la ligne s'arrête sur ton dernier coup
  h=g.copy(stack=False);h.turn=side;h.ep_square=None;u=[]
  for s in c.split():
    try:m=h.parse_san(s)
    except Exception as e:ERR+=1;print('ILLÉGAL',i,s,h.fen());break
    u.append(m.uci());h.push(m);h.turn=side
  x['fin']={'pourquoi':w.strip(),'plan':pn.strip(),'coups':u};P.append((i,g.fen(),u))
  if len(w)>115 or len(pn)>120:ERR+=1;print('long',i,len(w),len(pn))
T=json.load(open(A.replace('repertoire','trunk')));V={l['id'] for l in T['lines'] if not l.get('x')}|{x[0] for x in E}
print('sans fin',[y for y in by if y in V and 'fin' not in by[y]])
if len(sys.argv)>3:P=[q for q in P if q[0] in sys.argv[3].split(',')]
W=lambda c:100/(1+__import__('math').exp(-.00368208*max(-1500,min(1500,c))))
def job(a):
  k,p=a;e=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');e.configure({'Threads':1,'Hash':128});o=[];sc=lambda r,g:r['score'].pov(chess.WHITE if side else chess.BLACK).score(mate_score=3000);n=chess.engine.Limit(nodes=250000)
  for i,f,u in k[p::2]:
    g=chess.Board(f)
    if isinstance(u,str):
      a=sc(e.analyse(g,n),g);b=sc(e.analyse(g,n,root_moves=[chess.Move.from_uci(u)]),g)
      if W(a)-W(b)>=2.5:o.append(f'COURS {i} {g.san(chess.Move.from_uci(u))} {a}>{b}')
      continue
    if g.is_game_over() or not u:continue
    r=e.analyse(g,n,multipv=2);L=[]
    for x in r:
      h=g.copy(stack=False);h.push(x['pv'][0]);b=e.analyse(h,n);best=sc(b,h);res=[]
      for v in list(dict.fromkeys(u))[:2]:
        m=chess.Move.from_uci(v)
        if m in h.legal_moves:res.append((round(W(best)-W(sc(e.analyse(h,n,root_moves=[m]),h)),1),h.san(m)))
      L.append((g.san(x['pv'][0]),best,h.san(b['pv'][0]),res))
    if all(not y[3] or min(z[0] for z in y[3])>=3 or y[3][0][0]>=5 for y in L[:2]):o.append(f'PLAN {i} '+' // '.join(f'{a} {b} mieux {c} {d}' for a,b,c,d in L))
  e.quit();return o
if mode=='format':print('format ok' if not ERR else f'{ERR} erreurs',len(fins),'fins,',len(E),'coups ajoutés')
elif mode=='verif':
  with ThreadPoolExecutor(2) as ex:
    for o in ex.map(job,(( E+P,0),(E+P,1))):print('\n'.join(o))
else:
  json.dump(R,open(A,'w'),ensure_ascii=False,separators=(',',':'));print('écrit',len(fins))
