"""Est-ce que ça marche ? Une copie figée de moi (31 décembre 2026) dit, dans chaque nouvelle rapide, où elle s'attend à un mauvais réflexe ; on
regarde si je l'ai eu. L'app fait les comptes (app/src/core/preuve.ts).
    python preuve.py --user matt_chess00 --out sortie/ [--avant preuve.json]        (chaque nuit : seulement les parties nouvelles)
    python preuve.py --games parties.json --model copie.onnx --out sortie/ --depuis 2000   (le point de départ, hors ligne)
Un réflexe : un coup que la copie joue au moins 35 fois sur 100, et qui coûte 8 points de chances ou plus. La copie ne change JAMAIS : si elle apprenait
mes progrès, elle les attendrait. On lui donne aussi toujours le même Elo, le mien de décembre."""
import argparse,gzip,json,math,os,struct,subprocess
from pathlib import Path
import chess,numpy as np,onnxruntime as ort
from parties import chesscom,hist8,idx,tok
R=Path(__file__).resolve().parents[1]/'app'; BASE=R/'public/maia/maia3_5m-0.2.0.onnx'; FIGEE=R/'public/nemesis/moi-20261231.bin'
REFLEXE,COUTE,ELO,OFF,NOEUDS=.35,8,1915,150,120000
def modele(path):
    """Un .onnx tel quel, ou les écarts sur 4 bits posés sur Maia (comme patchModel dans l'app)."""
    b=Path(path).read_bytes()
    if not str(path).endswith('.onnx'):
        d=gzip.decompress(b); raw=bytearray(BASE.read_bytes()); n=struct.unpack('<I',d[:4])[0]; h=json.loads(d[4:4+n]); o=4+n; assert h['size']==len(raw)
        for off,r,c in h['t']:
            s=np.frombuffer(d,'<f4',r,o); o+=4*r; k=r*c; m=(k+1)//2; q=np.frombuffer(d,np.uint8,m,o); o+=m; v=np.empty(2*m,np.int8); v[::2]=q&15; v[1::2]=q>>4; v=np.where(v>7,v-16,v)[:k].reshape(r,c)
            w=np.frombuffer(raw,'<f4',k,off).reshape(r,c)+v*s[:,None]; raw[off:off+4*k]=w.astype('<f4').tobytes()
        assert o==len(d); b=bytes(raw)
    return ort.InferenceSession(b,providers=['CPUExecutionProvider'])
class Moteur:
    def __init__(s): s.p=subprocess.Popen([os.environ.get('STOCKFISH','/usr/games/stockfish')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1); s.w('setoption name Hash value 128')
    def w(s,x): s.p.stdin.write(x+'\n')
    def go(s,fen,moves=None):
        """Mes chances après chaque coup demandé (ou le meilleur)."""
        n=len(moves) if moves else 1; s.w(f'setoption name MultiPV value {n}'); s.w('position fen '+fen); s.w(f'go nodes {NOEUDS*n}'+(' searchmoves '+' '.join(moves) if moves else '')); out={}
        for l in s.p.stdout:
            t=l.split()
            if t and t[0]=='bestmove': return out
            if 'score' in t and 'pv' in t and 'lowerbound' not in t and 'upperbound' not in t: a=t.index('score'); c=int(t[a+2]); c=(1500 if c>0 else -1500) if t[a+1]=='mate' else max(-1500,min(1500,c)); out[t[t.index('pv')+1]]=100/(1+math.exp(-.00368208*c))
def reflexes(g,S,E,elo):
    """[demi-coup, probabilité, 1 si je l'ai joué, le coup]"""
    b=chess.Board(); h=[tok(b)]; X=[]; Q=[]
    for ply,s in enumerate(g['sans']):
        m=b.parse_san(s)
        if (b.turn==chess.WHITE)==g['w'] and ply>=8 and b.legal_moves.count()>1: X.append(hist8(h).astype(np.float32)); Q.append((ply,b.fen(),m,b.san(m)))
        b.push(m); h.append(tok(b))
    if not X: return []
    L=S.run(['logits_move'],{'tokens':np.array(X),'self_elo':np.full(len(X),elo+OFF),'oppo_elo':np.full(len(X),g['opp']+OFF)})[0]; out=[]
    for l,(ply,fen,m,san) in zip(L,Q):
        b=chess.Board(fen); mv=list(b.legal_moves); z=l[[idx(q,not b.turn) for q in mv]]; p=np.exp(z-z.max()); p/=p.sum(); k=int(p.argmax())
        if p[k]<REFLEXE: continue
        r=mv[k]; best=E.go(fen); u=next(iter(best)); w=best[u]
        if u==r.uci() or not 8<=w<=95: continue
        v=E.go(fen,[u,r.uci()])
        if len(v)==2 and v[u]-v[r.uci()]>=COUTE: out.append([ply,round(float(p[k]),3),int(m==r),b.san(r)])
    return out
if __name__=='__main__':
    A=argparse.ArgumentParser(); A.add_argument('--user',default='matt_chess00'); A.add_argument('--games'); A.add_argument('--model',default=str(FIGEE)); A.add_argument('--out',required=True); A.add_argument('--avant'); A.add_argument('--depuis',default='2026-12-31'); A.add_argument('--part',default='0/1'); a=A.parse_args(); O=Path(a.out); O.mkdir(parents=True,exist_ok=True)
    old=json.loads(Path(a.avant).read_text()) if a.avant and Path(a.avant).exists() else dict(games=[]); seen={g[0] for g in old['games']}
    G=json.loads(Path(a.games).read_text()) if a.games else chesscom(a.user,a.depuis[:7],('rapid',)); G=[g for g in G if g['date']>=a.depuis and g['id'] not in seen and g.get('cad','rapid')=='rapid' and len(g['sans'])>=16]
    i,n=map(int,a.part.split('/')); S=modele(a.model); E=Moteur(); new=[]
    for k,g in enumerate(sorted(G,key=lambda g:g['date'])):
        if k%n!=i: continue
        new.append([g['id'],g['date'],reflexes(g,S,E,g['elo'] if a.games else ELO)]); print(k,'/',len(G),len(new[-1][2]),flush=True)
    L=sorted(old['games']+new,key=lambda g:g[1]); (O/'preuve.json').write_text(json.dumps(dict(copie=Path(a.model).name,games=L),ensure_ascii=False,separators=(',',':'))); print(len(new),'nouvelles,',len(L),'en tout')
