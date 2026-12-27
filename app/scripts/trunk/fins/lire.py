import json,sys,chess
A='/home/claude/mattvar00/chess-drill/app/src/data/';R=json.load(open(A+'repertoire.json'));F=json.load(open('/home/claude/work/plans/fins.json'));W=json.load(open('/home/claude/work/plans/poids.json'))
S=sys.argv[1]
s=next(s for b in R['blocs'] for s in b['systemes'] if s['id']==S);v=None
for x in sorted((x for x in s['branches'] if x['id'] in W),key=lambda x:([i['ch'] for i in s['fil']].index(x['ch']),W[x['id']]['rare'],-W[x['id']]['w'])):
  w=W[x['id']]
  if w['V']!=v:v=w['V'];print('\n=====',v)
  print(f"# {x['id']} {w['w']}% {w['r'][0]}{'*' if w['rare'] else ''} {x['titre']} [{x.get('bilan')}]\n  {' '.join((str(i//2+1)+'.' if i%2==0 else '')+m['san'] for i,m in enumerate(x['moves']))}")
  for e,p in F[x['id']]['pv'][:2]:print('  ',e,p)
