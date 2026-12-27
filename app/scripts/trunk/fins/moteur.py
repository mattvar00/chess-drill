"""moteur.py <ids de cours, séparés par des virgules> : à la fin de chaque ligne, ses 3 meilleures réponses et la suite. → fins.json"""
import json,sys,os,chess,chess.engine
from concurrent.futures import ThreadPoolExecutor
A='/home/claude/mattvar00/chess-drill/app/src/data/';D='/home/claude/work/plans/fins.json';R=json.load(open(A+'repertoire.json'));T=json.load(open(A+'trunk.json'));LI={l['id']:l for l in T['lines'] if not l.get('x')}
O=json.load(open(D)) if os.path.exists(D) else {};S=set(sys.argv[1].split(','));J=[]
for b in R['blocs']:
  for s in b['systemes']:
    if s['id'] in S:
      for x in s['branches']:
        if x['id'] in LI:
          g=chess.Board();[g.push_uci(m['uci']) for m in x['moves']]
          if (g.turn==chess.WHITE)==(b['side']=='w'):g.pop()
          if O.get(x['id'],{}).get('fen')!=g.fen():J.append((x['id'],g))
def run(p):
  e=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');e.configure({'Threads':1,'Hash':256});o={}
  for i,g in J[p::2]:
    if g.is_game_over():o[i]={'fen':g.fen(),'pv':[]};continue
    r=e.analyse(g,chess.engine.Limit(time=2.5),multipv=3);o[i]={'fen':g.fen(),'pv':[[x['score'].pov(not g.turn).score(mate_score=3000),g.variation_san(x['pv'][:11])] for x in r]}
  e.quit();return o
with ThreadPoolExecutor(2) as ex:
  for o in ex.map(run,(0,1)):O.update(o)
json.dump(O,open(D,'w'),ensure_ascii=False);print('fini',len(J))
