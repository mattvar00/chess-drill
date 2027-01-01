import chess,chess.svg,chess.pgn,cairosvg,io
from PIL import Image,ImageDraw,ImageFont
from ex import E
T={'G':'1. Ta pièce gardait quelque chose','F':'2. Ton fou attaqué par son cavalier','D':'3. Ta dame, à portée d’un cavalier','C':'4. Tu pousses au centre, il prend'}
N={'189048417982':'isyah1, 8 déc., coup 11','191407924404':'hammeer1110, 31 déc., coup 19','190744540696':'Mazeros, 25 déc., coup 10','188901452402':'Ziadmohamed188, 6 déc., coup 14','190533444944':'Nima_810, 23 déc., coup 14','190740012336':'Vigger84, 25 déc., coup 14','190184746010':'abahae, 19 déc., coup 8','189042175726':'AmanHambleton12, 8 déc., coup 16'}
F=lambda s,b=0:ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if b else ''),s)
W=560;M=40;H=W+130;im=Image.new('RGB',(2*W+3*M,4*H+110),'white');d=ImageDraw.Draw(im)
d.text((M,24),'Rouge : ton coup.  Orange : sa réponse.  Vert : le bon coup.',font=F(26),fill='#333')
for i,(k,g,fen,mal,bon,pun) in enumerate(E):
    b=chess.Board(fen);a=b.parse_san(mal);z=b.parse_san(bon);c=b.copy();c.push(a);r=c.parse_san(pun.split()[0]);A=[chess.pgn.Arrow(m.from_square,m.to_square,color=q) for m,q in((z,'green'),(a,'red'),(r,'yellow'))]
    s=Image.open(io.BytesIO(cairosvg.svg2png(chess.svg.board(b,orientation=b.turn,arrows=A,size=W,colors={'square light':'#eeeed2','square dark':'#a9b98a','arrow green':'#1e8f3acc','arrow red':'#d32f2fcc','arrow yellow':'#f08c00cc'}).encode(),output_width=W))).convert('RGB')
    x=M+(i%2)*(W+M);y=80+(i//2)*H
    if i%2==0:d.text((x,y),T[k],font=F(28,1),fill='black')
    d.text((x,y+42),N[g]+(' (Noirs)' if not b.turn else ' (Blancs)'),font=F(21),fill='#444');im.paste(s,(x,y+74))
im.save('/mnt/project-files/idees/idees-planche.png')
