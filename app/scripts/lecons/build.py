"""Les leçons de Progrès : ce que je ne comprends pas dans chaque ouverture, écrit une fois à partir de mes parties, vérifié au moteur.
   BASE=<toutes les parties> python3 scripts/lecons/build.py  →  src/data/lecons.json (les leçons) et src/data/bilan.json (le bilan des parties d'avant).
   Chaque position reçoit son histoire : les coups d'une vraie partie qui y mène (celle que le texte cite d'abord), sinon la ligne du cours."""
import json,glob,os,re,chess,collections
D=os.path.dirname(os.path.abspath(__file__));R=os.path.join(D,'../../src/data/');B=json.load(open(os.environ['BASE']));B.sort(key=lambda g:g['d'])
MOIS=['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];CO={'vert':'ok','rouge':'ko','orange':'wa'}
jour=lambda d:f"{int(d[8:10])}{'er' if d[8:10]=='01' else ''} {MOIS[int(d[5:7])-1]}"
key=lambda b:b.board_fen()+' '+'bw'[b.turn]
# où chaque position est arrivée
IDX=collections.defaultdict(list)
for g in B:
  b=chess.Board()
  for k,u in enumerate(g['u'][:46]):IDX[key(b)].append((g,k));b.push_uci(u)
COURS={}
for bl in json.load(open(R+'repertoire.json'))['blocs']:
  for s in bl['systemes']:
    for br in s['branches']:
      b=chess.Board();S=[]
      for m in br['moves']:
        COURS.setdefault(key(b),list(S))
        try:b.push_san(m['san'])
        except Exception:break
        S.append(m['san'])
      COURS.setdefault(key(b),list(S))
for t in ('e4 c5 c3 Nc6 d4 cxd4 cxd4 d5 e5','e4 c5 c4 Nc6 Nc3 g6 g3 Bg7 Bg2 d6 Nge2 e6 d3 Nge7 O-O O-O Be3'):
  b=chess.Board();S=t.split();[b.push_san(x) for x in S];COURS[key(b)]=S
def dates(t,G):
  def f(m):
    N=[int(z) for z in re.findall(r'\d+',m[0])]
    if not N or max(N)>len(G):return m[0]
    D_=[jour(G[z-1]['d']) for z in N];return ('partie du ' if len(D_)==1 else 'parties des ')+', '.join(D_[:-1])+(' et ' if len(D_)>1 else '')+D_[-1]
  return re.sub(r'parties? (?:n° ?)?\d+(?:(?:, | et )\d+)*(?![\d ]*(?:sur|%|gagn|er |'+'|'.join(MOIS)+'))',f,t)
def tx(t,G):
  t=dates(t,G).replace("'",'’').replace('...','…').replace(' ?','\u00a0?').replace(' :','\u00a0:').replace(' !','\u00a0!').replace(' ;','\u00a0;').replace(' %','\u00a0%');return t
def coupe(t,n):
  P=re.split(r'(?<=[.!?])\s+(?=[A-ZÉÀ…])',t);a=''
  while P and len(a)+len(P[0])<=n:a+=(' ' if a else '')+P.pop(0)
  return (a,' '.join(P)) if a else (t,'')
def histoire(e,G,o,w,P):
  """les coups qui mènent à la position, et la partie d'où ils viennent"""
  k=key(chess.Board(e['fen']));L=[(g,n) for g,n in IDX.get(k,[]) if g['w']==w];T=set(re.findall(r'(\d+)(?:er)? ('+'|'.join(MOIS)+')',e['texte']))
  # « les 22 et 24 octobre »
  for m in re.finditer(r'((?:\d+(?:er)?(?:, | et )?)+) ('+'|'.join(MOIS)+')',e['texte']):T|={(d,m[2]) for d in re.findall(r'\d+',m[1])}
  dit=lambda g:(str(int(g['d'][8:10])),MOIS[int(g['d'][5:7])-1]) in T
  if L:
    L.sort(key=lambda x:(dit(x[0]),x[0]['o']==o,any(x[0] is q for q in P),x[0]['d']));g,n=L[-1];return g['s'][:n],[g['d'][:10],g['r'],g.get('opp') or '',str(g['id'])]
  if k in COURS:return COURS[k],None
  raise SystemExit(('sans histoire',o,e['fen']))
SG=json.load(open(D+'/signes.json')) if os.path.exists(D+'/signes.json') else {}
def signes(L):
  """les fautes d'une suite de coups : demi-coup, signe, chances perdues"""
  return {str(i+1):[z[0],int(z[1])] for i in range(len(L)) if (z:=SG.get(' '.join(L[:i+1])))}
OUT={};INDEX={}
for f in sorted(glob.glob(D+'/l/*.json')):
  if f.endswith('.bons.json'):continue
  n=os.path.basename(f)[:-5].replace('_',' ');o,c=n[:-2],n[-1];w=c=='0';G=[g for g in json.load(open(os.environ['BASE'])) if (g['o']==o or o=='Ton pion f') and g['w']==w];d=json.load(open(f));rf=D+'/recit/'+os.path.basename(f);REC=json.load(open(rf)) if os.path.exists(rf) else {};q=f[:-5]+'.bons.json';bons=json.load(open(q)) if os.path.exists(q) else {};I=[]
  for i,x in enumerate(d['incomprehensions']):
    S=[];P=[G[p['partie']-1] for p in x['preuves'] if p.get('partie') and p['partie']<=len(G)]
    for j,e in enumerate(x['etapes']):
      b=chess.Board(e['fen']);me=(b.turn==chess.WHITE)==w;h,src=histoire(e,G,o,w,P);M=[]
      for m in e.get('coups_san') or []:
        z=b.parse_san(m.replace('0-0-0','O-O-O').replace('0-0','O-O'));M.append(b.san(z));b.push(z)
      F=[[a,CO[c2]] for a,c2 in e.get('fleches') or []];K={c2 for _,c2 in F};k='ko' if 'ko' in K else 'ok' if 'ok' in K else ''
      ask=e.get('question',bool(M) and me and 'ok' in K and 'ko' not in K);ok=[]
      if ask:
        b0=chess.Board(e['fen']);ok=[b0.parse_san(M[0]).uci()];t=bons.get(f'{i}-{j}') or []
        ok=list(dict.fromkeys(ok+[u for u,p in t if t[0][1]-p<=1.5]))
      S.append({z:v for z,v in dict(h=' '.join(h),g=src,m=' '.join(M),a=F,c=e.get('cases') or [],e=signes(h+M),k=k,t=tx(e['texte'],G),q=ok,r={z:tx(v,G) for z,v in REC.get(f'{i}.{j}',{}).items()}).items() if v})
    pr=[]
    for p in x['preuves']:
      m=re.match(r'\D*?(\d+)(\.|…)',p.get('coups') or '')
      if not m or not p.get('partie') or p['partie']>len(G):continue
      g=G[p['partie']-1];k=(int(m[1])-1)*2+(0 if w else 1)
      if k<len(g['s']):pr.append([g['d'][:10],g['r'],' '.join(g['s'][:k+1]),str(g['id']),*[z for z in [signes(g['s'][:k+1])] if z]])
    I.append(dict(h=tx(x.get('court') or x['titre'],G),i=tx(coupe(x['idee'],262)[0],G),n=(re.match(r'\d+ sur \d+',x['compte']) or [''])[0],r=tx(x['regle'],G),s=S,p=pr,**({'w':tx(x['pourquoi'],G)} if x.get('pourquoi') else {})))
  OUT[f'{o}|{c}']=dict(t=tx(d['titre'],G),i=I,b=[tx(coupe(z,150)[0],G) for z in d['bien']][:2]);INDEX[f'{o}|{c}']=[[x['h'] for x in I]]
json.dump(OUT,open(R+'lecons.json','w'),ensure_ascii=False,separators=(',',':'))
C={};pe=B[0]['elo'];E={}
for g in B:
  r=C.setdefault(f"{g['o']}|{0 if g['w'] else 1}",[0,0,0,0,0]);r[0]+=1;r[1 if g['r']==100 else 2 if g['r']==50 else 3]+=1;r[4]+=g['elo']-pe;pe=g['elo'];E[g['d'][:10]]=g['elo']
json.dump(dict(jusqua=B[-1]['d'],parties=C,elo=[[d,e] for d,e in E.items()],lecons=INDEX),open(R+'bilan.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(OUT),'leçons,',sum(len(x['s']) for l in OUT.values() for x in l['i']),'étapes,',os.path.getsize(R+'lecons.json')//1024,'Ko ;',os.path.getsize(R+'bilan.json')//1024,'Ko')
print(OUT['Smith-Morra|1']['i'][0]['s'][:2])
