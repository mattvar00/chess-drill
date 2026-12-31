"""Prépare ce que l'app télécharge : les écarts entre Maia et ma copie, sur 4 bits (2 Mo au lieu de 22), et la liste des pièges.
    python livrer.py d/ sortie/ [ancien nemesis.json]"""
import datetime,gzip,json,struct,sys
from pathlib import Path
import chess,numpy as np,torch
from onnx import numpy_helper as nh
from ox import Ox,P
D,O=Path(sys.argv[1]),Path(sys.argv[2]); O.mkdir(parents=True,exist_ok=True); v=datetime.date.today().strftime('%Y%m%d'); n=Ox(); K=torch.load(D/'moi.pt'); raw=Path(P).read_bytes(); T=[]; body=b''
for i in n.m.graph.initializer:
    if i.name not in n.key: continue
    k=n.key[i.name]; base=nh.to_array(i); b=base.tobytes(); off=raw.find(b); assert base.dtype==np.float32 and off>=0 and raw.find(b,off+1)<0,i.name
    d=(K[k].numpy()-base); r=d.shape[0] if d.ndim>1 else 1; d=d.reshape(r,-1); s=np.quantile(np.abs(d),.9995,axis=1,keepdims=True)/7; s[s==0]=1; q=np.clip(np.round(d/s),-7,7).astype(np.int8).reshape(-1)
    if len(q)%2: q=np.append(q,0).astype(np.int8)
    T.append([off,r,d.shape[1]]); body+=s.astype('<f4').tobytes()+((q[::2]&15)|((q[1::2]&15)<<4)).astype(np.uint8).tobytes()
h=json.dumps(dict(size=len(raw),t=T)).encode(); (O/f'moi-{v}.bin').write_bytes(gzip.compress(struct.pack('<I',len(h))+h+body,9,mtime=0))
G=json.loads((D/'parties.json').read_text()); old=json.loads(Path(sys.argv[3]).read_text()) if len(sys.argv)>3 and Path(sys.argv[3]).exists() else dict(traps=[]); was={t['id']:t for t in old['traps']+old.get('fixed',[])}
L=[]
for c in 'wb':
    for t in json.loads((D/f'pieges_{c}.json').read_text()):
        b=chess.Board(); [b.push_san(s) for s in t['sans']]; id=c+':'+b.epd().rsplit(' ',1)[0]; L.append(dict(id=id,side=c,sans=t['sans'],bad=t['badsan'],badU=t['bad'],p=round(t['p'],2),p0=was.get(id,{}).get('p0',round(t['p'],2)),since=was.get(id,{}).get('since',G[-1]['date'][:10]),loss=t['loss'],top=t['top'],pv=t['pv'][:6],best=t['bestsan'],bestU=t['best'],good=t['good'],seen=t['seen'],did=t['did'],s=round(t['s'],3)))
L.sort(key=lambda t:-t['s']); L=L[:60]
# un piège d'avant est corrigé si mes vraies parties le disent : deux fois au moins dans la position depuis qu'il est connu, sans jamais y retomber
ids={t['id'] for t in L}; F=[]; met={i:[0,0] for i in was}
for g in G:
    b=chess.Board()
    for s in g['sans'][:32]:
        if (b.turn==chess.WHITE)==g['w']:
            i=('w' if g['w'] else 'b')+':'+b.epd().rsplit(' ',1)[0]
            if i in met and g['date'][:10]>was[i].get('since',old.get('until','')): met[i][0]+=1; met[i][1]+=b.parse_san(s).uci()==was[i]['badU']
        b.push_san(s)
F=[{**t,'p':0} for i,t in was.items() if met[i][0]>=2 and not met[i][1]]; done={t['id'] for t in F}; L=[t for t in L if t['id'] not in done]
(O/'nemesis.json').write_text(json.dumps(dict(v=v,model=(sys.argv[4] if len(sys.argv)>4 else '/api/nemesis/')+f'moi-{v}.bin',games=len(G),until=G[-1]['date'][:10],traps=L,fixed=F[:20]),ensure_ascii=False,separators=(',',':'))); print(len(L),'pièges,',len(F),'corrigés,',round((O/f'moi-{v}.bin').stat().st_size/1e6,2),'Mo')
