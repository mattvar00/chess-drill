import json,random,statistics as S
exec(open('/home/user/w/base.py').read().split('A=[L(p)')[0]);A=[L(p) for p in R];random.seed(1)
m=lambda G,k:(lambda a:sum(a)/len(a))([x for g in G for x in g[k]])
for n in(100,200):
    b=[];d=[]
    for _ in range(1500):
        G=random.choices(A,k=n);a=m(G,'moi');b.append(a);d.append(a-m(G,'adv'))
    print(n,'moi ±%.2f'%(1.96*S.stdev(b)),'moi-adv ±%.2f'%(1.96*S.stdev(d)),'P(moi<=3.9 sans progres)=%.3f'%(sum(x<=3.9 for x in b)/1500))
R.sort(key=lambda p:p['date']);A=[L(p) for p in R]
for i in range(0,488,122):print(R[i]['date'],round(m(A[i:i+122],'moi'),2),round(m(A[i:i+122],'adv'),2))
# transfert : 2 groupes, chance de voir +20 points
for n in(30,40,60,80,100):
    ok=fp=0
    for _ in range(4000):
        a=sum(random.random()<.6 for _ in range(n))/n;c=sum(random.random()<.4 for _ in range(n))/n;ok+=(a-c)>=.2;e=sum(random.random()<.4 for _ in range(n))/n;fp+=(e-c)>=.2
    print(n,'vrai +20 vu',ok/4000,'faux +20',fp/4000)
