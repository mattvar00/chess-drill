"""Rejoue le graphe ONNX de Maia-3 en torch, avec des poids entraînables : le modèle affiné garde exactement le même graphe, donc tourne pareil sur le téléphone."""
import onnx,torch,numpy as np,torch.nn as nn,torch.nn.functional as F
from onnx import numpy_helper as nh
from pathlib import Path
P=str(next((Path(__file__).parent.parent/'app/public/maia').glob('maia3_5m-*.onnx'),''))   # copié par app/scripts/copy-maia.mjs
DT={1:torch.float32,6:torch.int32,7:torch.int64,9:torch.bool,11:torch.float64,10:torch.float16}
class Ox(nn.Module):
    """Rejoue le graphe ONNX en torch, poids entraînables."""
    def __init__(s,path=P):
        super().__init__(); s.m=onnx.load(path); g=s.m.graph
        s.nodes=[(n.op_type,list(n.input),list(n.output),{a.name:onnx.helper.get_attribute_value(a) for a in n.attribute}) for n in g.node]
        s.P=nn.ParameterDict(); s.C={}; s.key={}
        for i in g.initializer:
            t=torch.from_numpy(nh.to_array(i).copy())
            if t.is_floating_point() and t.numel()>1: k=i.name.replace('.','_').replace(':','_').replace('/','_'); s.key[i.name]=k; s.P[k]=nn.Parameter(t.float())
            else: s.C[i.name]=t
        last={}
        for j,(o,i,_,_) in enumerate(s.nodes):
            for x in i: last[x]=j
        s.last=last
    def forward(s,tok,a,b,need=('logits_move','logits_value')):
        v=dict(s.C); v.update({n:s.P[k] for n,k in s.key.items()}); v.update(tokens=tok,self_elo=a,oppo_elo=b); v['']=None
        for j,(op,i,o,at) in enumerate(s.nodes):
            x=[v[k] for k in i]; r=OPS[op](x,at)
            if not isinstance(r,(list,tuple)): r=[r]
            for k,q in zip(o,r): v[k]=q
            for k in set(i):
                if s.last.get(k)==j and k and k not in need: v.pop(k,None)
        return [v[k] for k in need]
    def save(s,path):
        for i in s.m.graph.initializer:
            if i.name in s.key: i.CopyFrom(nh.from_array(s.P[s.key[i.name]].detach().numpy().astype(nh.to_array(i).dtype),i.name))
        onnx.save(s.m,path)
L=lambda t:[int(q) for q in t.reshape(-1).tolist()]
def unsq(x,at):
    ax=L(x[1]) if len(x)>1 else at['axes']; t=x[0]; n=t.dim()+len(ax)
    for a in sorted(q%n for q in ax): t=t.unsqueeze(a)
    return t
def sq(x,at):
    ax=L(x[1]) if len(x)>1 else at.get('axes'); t=x[0]
    if ax is None: return t.squeeze()
    for a in sorted((q%t.dim() for q in ax),reverse=True): t=t.squeeze(a)
    return t
def gather(x,at):
    a=at.get('axis',0)%max(1,x[0].dim()); i=x[1].long(); i=torch.where(i<0,i+x[0].shape[a],i)
    r=torch.index_select(x[0],a,i.reshape(-1)); return r.reshape(x[0].shape[:a]+i.shape+x[0].shape[a+1:])
def reshape(x,at):
    s=L(x[1]); s=[x[0].shape[k] if q==0 and not at.get('allowzero') else q for k,q in enumerate(s)]; return x[0].reshape(s)
def slc(x,at):
    st,en=L(x[1]),L(x[2]); ax=L(x[3]) if len(x)>3 and x[3] is not None else range(len(st)); sp=L(x[4]) if len(x)>4 and x[4] is not None else [1]*len(st)
    t=x[0]; ix=[slice(None)]*t.dim()
    for a,b,c,d in zip(st,en,ax,sp): ix[c]=slice(a,b if b<2**31-1 else None,d)
    return t[tuple(ix)]
def rm(x,at):
    ax=L(x[1]) if len(x)>1 and x[1] is not None else at.get('axes'); return x[0].mean(dim=ax,keepdim=bool(at.get('keepdims',1)))
def gemm(x,at):
    a=x[0].T if at.get('transA') else x[0]; b=x[1].T if at.get('transB') else x[1]; r=at.get('alpha',1.)*(a@b); return r+at.get('beta',1.)*x[2] if len(x)>2 and x[2] is not None else r
def ln(x,at):
    a=at.get('axis',-1); t=x[0]; d=t.shape[a:]; return F.layer_norm(t,d,x[1],x[2] if len(x)>2 else None,at.get('epsilon',1e-5))
def clip(x,at): return torch.clamp(x[0],x[1] if len(x)>1 else None,x[2] if len(x)>2 else None)
def gnd(x,at):
    b=at.get('batch_dims',0); assert b==0; i=x[1].long(); return x[0][tuple(i[...,k] for k in range(i.shape[-1]))]
def div(x,at): return x[0]/x[1] if x[0].is_floating_point() else torch.div(x[0],x[1],rounding_mode='trunc')
def const(x,at): return torch.from_numpy(nh.to_array(at['value']).copy()) if 'value' in at else torch.tensor(at.get('value_float',at.get('value_int',at.get('value_ints'))))
OPS=dict(Add=lambda x,a:x[0]+x[1],Sub=lambda x,a:x[0]-x[1],Mul=lambda x,a:x[0]*x[1],Div=div,Unsqueeze=unsq,Squeeze=sq,Gather=gather,Reshape=reshape,Transpose=lambda x,a:x[0].permute(a['perm']),MatMul=lambda x,a:x[0]@x[1],
 Concat=lambda x,a:torch.cat(x,a['axis']),Gemm=gemm,ReduceMean=rm,Erf=lambda x,a:torch.erf(x[0]),Slice=slc,LayerNormalization=ln,Pow=lambda x,a:torch.pow(x[0],x[1]),Sqrt=lambda x,a:torch.sqrt(x[0]),Reciprocal=lambda x,a:1/x[0],
 Shape=lambda x,a:torch.tensor(x[0].shape)[a.get('start',0):a.get('end')],Einsum=lambda x,a:torch.einsum(a['equation'].decode(),*x),Softmax=lambda x,a:torch.softmax(x[0],a.get('axis',-1)),Expand=lambda x,a:x[0].expand(torch.broadcast_shapes(tuple(x[0].shape),tuple(L(x[1])))),
 Clip=clip,Cast=lambda x,a:x[0].to(DT[a['to']]),GatherND=gnd,Relu=lambda x,a:torch.relu(x[0]),Constant=const)
