"""Met dans l'app les textes du coach qui ont passé les deux relectures : le contrôle (verif.py) et le contradicteur (verdicts.json).
    python3 livrer.py textes.json sujets.json verdicts.json ../../app/src/data/coach.json"""
import json,sys,chess
from verif import controle
def main(t,s,v,out):
    T={x['id']:x for x in json.load(open(t))};S={x['id']:x for x in json.load(open(s))};V={x['n']:x for x in json.load(open(v))} if v!='-' else {}
    D=json.load(open(out));n=[0,0,0]
    for i,x in T.items():
        w=V.get(x['n'],{'verdict':'garder'})
        if w['verdict']=='rejeter': n[2]+=1;continue
        if w['verdict']=='corriger': x={**x,**{k:w[k] for k in('mal','bon','cle') if w.get(k)}};n[1]+=1
        e=controle(x,S[i])
        if e: print('écarté',x['n'],e);n[2]+=1;continue
        b=chess.Board(S[i]['fen']);D[' '.join(S[i]['fen'].split()[:3])+'|'+b.parse_san(S[i]['coup_joue']).uci()]=dict(cle=x['cle'],mal=x['mal'],bon=x['bon'],b=b.parse_san(S[i]['bon_coup']).uci());n[0]+=1
    open(out,'w').write('{\n'+',\n'.join(json.dumps(k,ensure_ascii=False)+':'+json.dumps(D[k],ensure_ascii=False,separators=(',',':')) for k in sorted(D))+'\n}\n');print('gardés',n[0],'dont corrigés',n[1],'; écartés',n[2],'; total',len(D))
main(*sys.argv[1:5])
