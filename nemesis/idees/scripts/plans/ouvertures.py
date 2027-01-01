"""Par ouverture du cours : ou je quitte la theorie, et ce que je perds avant / juste apres."""
import json,collections,statistics as st,re
P=[p for p in json.load(open('/home/user/w/data/parties.json')) if p['cadence']=='rapid']
print(collections.Counter((p['cours'].get('sortie') or {}).get('verdict') for p in P if p['cours']))
def pertes(p):
    w=p['chances'];b=p['couleur']=='blancs';n=len(p['coups'].split());o={}
    for i in range(0 if b else 1,min(n,len(w)-1),2):
        if None in(w[i],w[i+1]):continue
        d=w[i]-w[i+1];o[i]=max(0,d if b else -d)
    return o
def titre(p):return p['cours']['titre'] if p['cours'] else 'hors cours'
def nom(p):
    o=p['ouverture'] or ''
    for k,v in(('Kings Indian','Est-indienne'),('Dutch','Hollandaise'),('Rossolimo','Rossolimo'),('Nyezhmetdinov','Rossolimo')):
        if k in o:return v
    return p['cours']['titre'] if p['cours'] else 'hors cours'
def table(cle,mini=8):
    G=collections.defaultdict(list)
    for p in P:G[(p['couleur'],cle(p))].append(p)
    R=[]
    for (c,k),X in G.items():
        if len(X)<mini:continue
        av=[];ap=[];tard=[];ch=[];s=[];toi=bad=0
        for p in X:
            e=pertes(p);S=p['cours']['suivi'] if p['cours'] else 0;s.append(S/2);q=(p['cours'] or {}).get('sortie') or {}
            toi+=q.get('qui')=='toi';bad+=q.get('qui')=='toi' and q.get('verdict')=='à corriger'
            av.append(sum(v for i,v in e.items() if i<S));ap+=[v for i,v in e.items() if S<=i<S+16];tard+=[v for i,v in e.items() if S+16<=i<50]
            w=p['chances'];i=min(24,len(w)-1)
            if w[i] is not None:ch.append(w[i] if c=='blancs' else 100-w[i])
        R.append(dict(c=c,k=k,n=len(X),sortie=st.mean(s),toi=toi,bad=bad,avant=st.mean(av),apres=st.mean(ap)*8 if ap else 0,se=8*st.stdev(ap)/len(ap)**.5,tard=st.mean(tard)*8 if tard else 0,ch12=st.mean(ch),se12=st.stdev(ch)/len(ch)**.5))
    for r in sorted(R,key=lambda r:-r['n']):print(f"{r['c'][:2]} {r['k'][:48]:48} n{r['n']:3} sortie {r['sortie']:.1f}e | moi1er {100*r['toi']//r['n']:3}% dont faute {100*r['bad']//r['n']:3}% | avant {r['avant']:4.1f} | 8 coups apres {r['apres']:4.0f} ±{2*r['se']:.0f} | ensuite {r['tard']:4.0f} | chances12 {r['ch12']:.0f} ±{2*r['se12']:.0f}")
table(titre,4)
