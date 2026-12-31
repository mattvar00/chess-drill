"""Les cadeaux du cours : pour chaque ligne, le demi-coup du premier coup adverse qui coûte 4 points de chances ou plus. Le Némésis s'arrête avant.
À relancer quand le cours change, puis `npx tsx scripts/critiques.ts` :   python cadeaux.py"""
import json,math,os,subprocess
from multiprocessing import Pool
from pathlib import Path
import chess
R=Path(__file__).resolve().parents[1]/'app/src/data'; COUTE,NOEUDS=4,150000
wp=lambda c:100/(1+math.exp(-.00368208*max(-1500,min(1500,c)))); E=None
def perte(a):
    """Ce que coûte un coup, en points de chances : le meilleur et lui, cherchés à effort égal."""
    global E
    E=E or subprocess.Popen([os.environ.get('STOCKFISH','/usr/games/stockfish')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True); fen,u=a
    def go(x):
        E.stdin.write(f'position fen {fen}\ngo nodes {NOEUDS}{x}\n'); E.stdin.flush(); c=0; pv=None
        for l in E.stdout:
            t=l.split()
            if 'score' in t and 'pv' in t and 'lowerbound' not in t and 'upperbound' not in t: j=t.index('score'); c=int(t[j+2]); c=(1500 if c>0 else -1500) if t[j+1]=='mate' else c; pv=t[t.index('pv')+1]
            if l.startswith('bestmove'): return c,pv
    a0,p=go(''); a1=a0 if p==u else go(' searchmoves '+u)[0]; return a,wp(max(a0,a1))-wp(a1)
if __name__=='__main__':
    P={}
    for bl in json.loads((R/'repertoire.json').read_text())['blocs']:
        for s in bl['systemes']:
            for br in s['branches']:
                b=chess.Board()
                for m in br['moves']:
                    x=b.parse_san(m['san'])
                    if (b.turn==chess.WHITE)!=(bl['side']=='w'): P.setdefault((b.fen(),x.uci()),[]).append((br['id'],b.ply()))
                    b.push(x)
    out={}
    with Pool() as p:
        for a,l in p.imap_unordered(perte,list(P),chunksize=8):
            if l>=COUTE:
                for i,ply in P[a]: out[i]=min(out.get(i,999),ply)
    (R/'cadeaux.json').write_text(json.dumps(dict(sorted(out.items())),separators=(',',':'))+'\n'); print(len(P),'coups,',len(out),'lignes coupées')
