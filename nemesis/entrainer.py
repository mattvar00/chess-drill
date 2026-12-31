"""Affine Maia-3 sur mes coups. Les dernières parties servent de contrôle : si la copie n'y devine pas mieux mes coups que Maia, rien n'est publié.
    python entrainer.py d/"""
import json,sys,time
from pathlib import Path
import numpy as np,torch,torch.nn.functional as F
from ox import Ox
D=Path(sys.argv[1]); Z=np.load(D/'coups.npz'); X,M,L=Z['X'],Z['M'],Z['L']; HOLD=min(60,int(M[-1,0])//8); OFF=150; BS=64; LR=1.5e-4; torch.manual_seed(0); rng=np.random.default_rng(0)   # OFF : de l'échelle Chess.com à celle de Lichess
cut=M[-1,0]+1-HOLD; tr=np.where(M[:,0]<cut)[0]; te=np.where(M[:,0]>=cut)[0]
def batch(i): return torch.from_numpy(np.unpackbits(X[i],axis=1).reshape(-1,64,96)).float(),torch.from_numpy(M[i,3]+OFF),torch.from_numpy(M[i,4]+OFF),torch.from_numpy(M[i,2]),torch.from_numpy(np.unpackbits(L[i],axis=1)[:,:4352].astype(bool))
def out(n,i): x,a,b,y,l=batch(i); return n(x,a,b,('logits_move',))[0].masked_fill(~l,-1e9),y
def score(n):
    s=c=0
    with torch.no_grad():
        for k in range(0,len(te),128): o,y=out(n,te[k:k+128]); s+=F.cross_entropy(o,y,reduction='sum').item(); c+=(o.argmax(1)==y).sum().item()
    return round(s/len(te),4),round(c/len(te),4)
n=Ox(); before=score(n); print('Maia',before,flush=True); o=rng.permutation(tr); S=len(o)//BS; opt=torch.optim.AdamW(n.parameters(),lr=LR,weight_decay=.01); ema={k:p.detach().clone() for k,p in n.P.items()}; t=time.time()
for s in range(S):   # un seul passage : au deuxième, il apprend mes parties par cœur et devine moins bien les suivantes (mesuré)
    for q in opt.param_groups: q['lr']=LR*min(1,(s+1)/50)*(.525+.475*np.cos(np.pi*s/(2*S)))
    loss=F.cross_entropy(*out(n,o[s*BS:(s+1)*BS])); opt.zero_grad(); loss.backward(); torch.nn.utils.clip_grad_norm_(n.parameters(),1.); opt.step()
    for k,p in n.P.items(): ema[k].lerp_(p.detach(),.005 if s>200 else .05)
    if s%100==0: print(f'{s}/{S}',round(loss.item(),3),int(time.time()-t),'s',flush=True)
for k,p in n.P.items(): p.data.copy_(ema[k])
after=score(n); print('ma copie',after); torch.save(ema,D/'moi.pt'); (D/'score.json').write_text(json.dumps(dict(maia=before,moi=after,coups=len(te))))
if after[0]>=before[0]: sys.exit('Ma copie ne fait pas mieux que Maia : rien à publier.')
