import json,chess,chess.engine,chess.svg,chess.pgn,cairosvg,io
from multiprocessing import Pool
from PIL import Image,ImageDraw,ImageFont
from tout import wp
P={p['id']:p for p in json.load(open('/home/user/w/data/parties.json'))}
# plan, partie, demi-coup, bon, suite (coup adverse + idee)
X=[('B','190532859940',29,'d4'),('B','191291959570',45,'d5'),('A','190850485582',19,'a6'),('A','189066269440',23,'b4'),('E','190890624630',15,'Nd4'),('E','191314599142',19,'Nd4')]
T={'B':'1. Pousser le pion central avant qu’il te bloque','A':'2. Chasser sa pièce avec ton pion a ou b','E':'3. Sauter au centre en attaquant sa dame ou un fou'}
def f(x):
    k,g,i,bon=x;p=P[g];S=p['coups'].split();b=chess.Board()
    for s in S[:i]:b.push_san(s)
    me=b.turn;E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish');E.configure({'Hash':128});r=[]
    for s in(bon,S[i]):
        c=b.copy();c.push_san(s);a=E.analyse(c,chess.engine.Limit(nodes=3000000));r.append((s,round(wp(a['score'].pov(me).score(mate_score=3000))),c.variation_san(a['pv'][:7])))
    E.quit();return dict(plan=k,partie=g,i=i,coup=i//2+1,fen=b.fen(),joue=S[i],bon=bon,bon_w=r[0][1],joue_w=r[1][1],suite_bon=r[0][2],suite_jeu=r[1][2],vraie=' '.join(S[i:i+6]),date=p['date'][:10],adv=p['adversaire'],res=p['resultat'],url=p['url'],moi=p['couleur'],ouv=(p['cours'] or {}).get('titre'),apres=(i-(p['cours'] or {}).get('suivi',0))/2)
if __name__=='__main__':
    with Pool(3) as q:O=q.map(f,X,1)
    json.dump(O,open('exemples.json','w'),ensure_ascii=False,indent=1)
    for o in O:print({k:v for k,v in o.items() if k!='fen'})
    V=json.load(open('../refut2/verdict2.json'));tot=0
    from demande import occ
    D={(o['g'],o['i']//2+1):o for o in occ() if o['moi']}
    for k in('B2','A','E'):
        C=[c for c in V[k]['cas'] if c['verdict']=='tient'];s=sum(c['perte'] for c in C);tot+=s;print(k,len(C),len({c['partie'] for c in C}),round(s,1))
        for c in C:
            p=P[c['partie']];o=D[c['partie'],c['coup']];q=p['cours'] or {};print('   ',c['partie'],c['coup'],c.get('bon'),c['perte'],q.get('titre'),'+%.0f'%((o['i']-q.get('suivi',0))/2))
    print('points/partie',tot/488)
    F=lambda s,b=0:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else ''),s)
    mois={'11':'nov.','12':'déc.','01':'janv.'};W=560;M=40;H=W+140;im=Image.new('RGB',(2*W+3*M,3*H+80),'white');d=ImageDraw.Draw(im)
    d.text((M,24),'Rouge : ton coup.  Vert : le bon coup.  À toi de jouer, ton camp est en bas.',font=F(24),fill='#333')
    for n,o in enumerate(O):
        b=chess.Board(o['fen']);A=[chess.pgn.Arrow(m.from_square,m.to_square,color=c) for m,c in((b.parse_san(o['bon']),'green'),(b.parse_san(o['joue']),'red'))]
        s=Image.open(io.BytesIO(cairosvg.svg2png(chess.svg.board(b,orientation=b.turn,arrows=A,size=W,colors={'square light':'#eeeed2','square dark':'#a9b98a','arrow green':'#1e8f3acc','arrow red':'#d32f2fcc'}).encode(),output_width=W))).convert('RGB')
        x=M+(n%2)*(W+M);y=80+(n//2)*H
        if n%2==0:d.text((x,y),T[o['plan']],font=F(26,1),fill='black')
        d.text((x,y+42),f"{o['adv']}, {int(o['date'][8:])} {mois[o['date'][5:7]]}, coup {o['coup']} : {o['bon_w']} % contre {o['joue_w']} %",font=F(20),fill='#444');im.paste(s,(x,y+74))
    im.save('/mnt/project-files/idees/plans-planche.png')
