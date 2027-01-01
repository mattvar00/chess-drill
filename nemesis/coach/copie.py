"""Maia-3 et ma copie en Python, sans torch : quels coups un joueur de mon niveau, et moi, jouerions ici."""
import sys,gzip,json,struct,glob,numpy as np,chess,onnxruntime as ort
from pathlib import Path
R=str(Path(__file__).resolve().parents[2])+'/'; sys.path.insert(0,R+'nemesis')
from parties import tok,hist8,idx
B=open(glob.glob(R+'app/public/maia/maia3_5m-*.onnx')[0],'rb').read()
def patch(raw,f):
    z=gzip.decompress(open(f,'rb').read()); n=struct.unpack('<I',z[:4])[0]; h=json.loads(z[4:4+n]); p=4+n; out=bytearray(raw); assert h['size']==len(raw)
    for off,r,c in h['t']:
        s=np.frombuffer(z,'<f4',r,p); p+=4*r; k=r*c; q=np.frombuffer(z,np.uint8,(k+1)//2,p); p+=(k+1)//2
        v=np.empty(2*len(q),np.int8); v[::2]=q&15; v[1::2]=q>>4; v=np.where(v>7,v-16,v)[:k].reshape(r,c).astype(np.float32)
        a=np.frombuffer(raw,'<f4',k,off).reshape(r,c)+v*s[:,None]; out[off:off+4*k]=a.astype('<f4').tobytes()
    assert p==len(z); return bytes(out)
O=ort.SessionOptions(); O.intra_op_num_threads=1; O.log_severity_level=3
MAIA=ort.InferenceSession(B,O); MOI=ort.InferenceSession(patch(B,R+'app/public/nemesis/moi-20261231.bin'),O)
T=np.float32 if 'float' in {i.name:i.type for i in MAIA.get_inputs()}['self_elo'] else np.int64
def coups(s,b,elo=2050):
    """Sans l'historique : la position répétée huit fois, comme au début d'une partie."""
    x=hist8([tok(b)]).reshape(1,64,96).astype(np.float32); e=np.array([elo],T); l=s.run(['logits_move'],{'tokens':x,'self_elo':e,'oppo_elo':e})[0][0]
    L=list(b.legal_moves); v=np.array([l[idx(m,not b.turn)] for m in L]); p=np.exp(v-v.max()); p/=p.sum(); return sorted(zip(L,p.tolist()),key=lambda z:-z[1])
