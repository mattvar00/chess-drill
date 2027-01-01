import json,chess,statistics as st,collections
from plan import P
R={'A':'Un pion a ou b avance : il chasse une pièce ou gagne de la place sur l’aile. Sans lui, la pièce adverse reste et la position se dégrade.',
'B':'Un pion central c, d ou e avance sans contact : il gagne de la place et gêne ses pièces. Sans lui, l’adversaire joue au centre le premier.',
'C':'Le cavalier recule pour garder la position ou pour revenir sur une meilleure case. À la place, il reste mal placé ou s’échange mal.',
'D':'Une tour qui ne fait rien va sur une colonne utile. À la place, la partie se joue sans elle.',
'E':'Le cavalier va sur une case centrale avancée (c4 à f5). À la place, il reste passif et l’adversaire prend l’initiative.'}
N=dict(A='Le petit pion a ou b',B='Gagner de la place au centre',C='Le cavalier recule pour mieux revenir',D='Réveiller la tour',E='Le cavalier au centre')
C=[]
for e in json.load(open('synth.json')):
    if e['F'] not in R or not e['bon2']:continue
    p=P[e['g']];i=e['tours'][0][0];c=p['cours'] or {}
    C.append(dict(plan=e['F'],nom=N[e['F']],partie=e['g'],date=p['date'],adversaire=p['adversaire'],url=p['url'],moi=p['couleur'],coup=i//2+1,fen=e['fen0'],joue=e['r']['joue']['pv'].split()[0],bon=e['r']['plan']['pv'].split()[0],avant=e['r']['plan']['w'],perte=e['perte2'],suite_bon=e['r']['plan']['pv'],suite_joue=e['r']['joue']['pv'],offert=e['offre'],offert_mediane_autres=e.get('autres_med'),rang=[e.get('rang'),e.get('n_autres')],lent=e['lent'],ouverture=c.get('titre') or 'hors cours',coups_apres_theorie=round((i-c.get('suivi',0))/2,1)))
C.sort(key=lambda c:(c['plan'],not c['lent'],-c['perte']))
json.dump(dict(raisons=R,noms=N,cas=C),open('plans_cas.json','w'),ensure_ascii=False,indent=1)
for k in N:
    X=[c for c in C if c['plan']==k];print(k,N[k],len(X),len({c['partie'] for c in X}),'apres theorie mediane',st.median(c['coups_apres_theorie'] for c in X),collections.Counter(c['ouverture'] for c in X).most_common(4))
print('points/partie 11-25',sum(c['perte'] for c in C if c['coup']>=11)/488, 'tous',sum(c['perte'] for c in C)/488,len(C),len({c['partie'] for c in C}))
for c in C:
    if c['lent']:print(c['plan'],c['partie'][-6:],c['coup'],c['moi'][0],c['bon'],'/',c['joue'],c['avant'],c['perte'],'|',c['suite_bon'],'|',c['suite_joue'],'|',c['fen'].split()[0])
