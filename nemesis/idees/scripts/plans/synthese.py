import json,collections,math,chess,sys
from demande import occ
from final import famille
from plan import P,runs
NOM=dict(A='pion a/b',B='pion central sans contact',C='cavalier qui recule',D='tour qui dort',E='cavalier au centre',F='echange des dames')
O=json.load(open('final.json'));ok=[]
for e in O:
    r=e['r'];l=r['plan']['w']-r['joue']['w'];e['perte2']=round(l,1);e['dmj']=r['joue']['dm'];e['dmp']=r['plan']['dm']
    e['lent']=abs(e['dmj'])<=1 and abs(e['dmp'])<=1
    if e['F']=='F':e['rend']=None if r.get('sans_dames') is None else round(r['sans_dames']-r['joue']['w'],1)
    e['bon2']=l>=3 and (e['F']!='F' or (e['rend'] is not None and e['rend']>=.5*l))
T=collections.defaultdict(lambda:{1:[],0:[]})
for o in occ():
    f=famille(dict(fen0=o['fen'],t=o['t'],tours=[(0,o['bon'][0])]))
    if f:T[f][int(o['moi'])].append(o)
R,_=runs();rep={}
for r in R:
    if r['moi']:
        for k,x in enumerate(r['tours']):rep[r['g'],x[0],x[1]]=max(rep.get((r['g'],x[0],x[1]),0),k+1)
refl={(c['partie'],c['coup']) for c in json.load(open('/mnt/project-files/idees/cas.json'))}
for f in 'ABCDEF':
    d=T[f];n,N=len(d[1]),len(d[0]);k,K=sum(o['ok'] for o in d[1]),sum(o['ok'] for o in d[0]);q=(k+K)/(n+N);z=(K/N-k/n)/math.sqrt(q*(1-q)*(1/n+1/N))
    X=[e for e in O if e['F']==f];B=[e for e in X if e['bon2']];L=[e for e in B if e['lent']]
    print(f"{f} {NOM[f]:26} moi {k}/{n}={100*k//n}% adv {K}/{N}={100*K//N}% z{z:.1f} | testes {len(X)} tiennent {len(B)} ({len({e['g'] for e in B})} parties) lents {len(L)} ({len({e['g'] for e in L})} parties) points {sum(e['perte2'] for e in B):.0f} | deja possible au tour d'avant {sum(rep.get((e['g'],e['tours'][0][0],e['tours'][0][1]),1)>1 for e in B)} | deja reflexe {sum((e['g'],e['tours'][0][0]//2+1) in refl for e in B)}")
json.dump([e for e in O],open('synth.json','w'))
