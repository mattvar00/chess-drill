"""Episodes : plan possible >=N tours de suite, jamais joue (meme geste), et valeur perdue pendant ce temps, sans gaffe unique >12."""
import json,sys,chess,collections
from plan import runs,P
def episodes(N=3,S=4,cap=12,R=None):
    R=R or runs()[0];E=[]
    for r in R:
        if r['joue'] or len(r['tours'])<N:continue
        q=[max(0,x[5]-x[6]) for x in r['tours']];
        if max(q)>cap:continue
        r['perte']=sum(q);r['pertes']=[round(v,1) for v in q]
        if r['perte']>=S:E.append(r)
    return E
if __name__=='__main__':
    R=runs()[0]
    for N,S in((3,0),(3,4),(2,4)):
        E=episodes(N,S,R=R);print('\nN>=%d perte>=%d : moi %d adv %d'%(N,S,sum(e['moi'] for e in E),sum(not e['moi'] for e in E)))
        c=collections.defaultdict(lambda:[set(),set()]);occ=collections.Counter((r['t'],r['moi']) for r in R if len(r['tours'])>=1)
        for e in E:c[e['t']][0 if e['moi'] else 1].add(e['g'])
        for t,(a,b) in sorted(c.items(),key=lambda z:-len(z[1][0])):print('  %-28s moi %3d/%4d parties  adv %3d/%4d'%(t,len(a),occ[t,True],len(b),occ[t,False]))
