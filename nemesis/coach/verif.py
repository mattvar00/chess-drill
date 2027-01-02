"""Contrôle : python3 verif.py t1.json s1.json. Chaque coup cité doit être joué, par le bon camp, dans une des preuves ; chaque « ton cavalier b4 » doit avoir existé."""
import json,re,sys,chess
PC={'pion':1,'cavalier':2,'fou':3,'tour':4,'dame':5,'roi':6}
COUP=re.compile(r"(…?)(O-O-O|O-O|[NBRQK][a-h]?[1-8]?x?[a-h][1-8][+#]?|[a-h]x[a-h][1-8](?:=[NBRQ])?[+#]?|[a-h][1-8]=[NBRQ][+#]?)")
def controle(x,s):
    b=chess.Board(s['fen']);me=b.turn;P=[b];C=set();E=[]
    for L in x.get('preuves',[]):
        c=b.copy()
        for t in L.replace('…','').split():
            try: m=c.parse_san(t)
            except Exception: E.append(f'preuve illégale : {t} dans « {L} »');break
            C.add((c.turn,re.sub('[+#]','',c.san(m))));c.push(m);P.append(c.copy())
    t=x['mal']+' '+x['bon']
    for d,m in COUP.findall(t):
        k=re.sub('[+#]','',m);col=chess.BLACK if d else chess.WHITE
        if (col,k) not in C: E.append(f"{d}{m} n'est joué par {'les Noirs' if d else 'les Blancs'} dans aucune preuve")
    for q,p,c in re.findall(r"\b(ton|ta|son|sa) (pion|cavalier|fou|tour|dame|roi)(?: en)? ([a-h][1-8])\b",t):
        col=me if q in('ton','ta') else not me
        if not any((y:=z.piece_at(chess.parse_square(c))) and y.color==col and y.piece_type==PC[p] for z in P): E.append(f"« {q} {p} {c} » n'existe dans aucune preuve")
    for k in('mal','bon'):
        n=len(x[k].split())
        if n>26: E.append(f'{k} trop long : {n} mots')
    if re.search(r'(?<![…\w])[CFTD][a-h]?x?[a-h][1-8]',t): E.append('notation française : écris N B R Q K')
    if re.search(r'coup calme|problème disparaît|avantage disparaît|équivalent|matériel (reste|est) égal|[+-]\d',t): E.append('formule creuse ou chiffre')
    if len(COUP.findall(t))>4: E.append('plus de 4 coups')
    return E
def moteur(x,s,e,prof=18,tol=6):
    """Les preuves, rejouées au moteur : après mon erreur, ses coups sont bons et j'y perds ; après le bon coup, les miens sont bons et je tiens."""
    from math import exp
    b=chess.Board(s['fen']);me=b.turn;E=[];pl=b.parse_san(s['coup_joue']);W=lambda c:(0 if c.turn==me else 100) if c.is_checkmate() else 50 if c.is_game_over() else 100/(1+exp(-0.00368208*e.analyse(c,chess.engine.Limit(depth=prof))['score'].pov(me).score(mate_score=10000)))
    w0=W(b)
    for L in x.get('preuves',[]):
        c=b.copy();M=[]
        for t in L.replace('…','').split(): M.append(c.parse_san(t));c.push(M[-1])
        bad=bool(M) and M[0]==pl;c=b.copy();w=w0
        for m in M:
            camp=c.turn;n=c.san(m);c.push(m);v=W(c)
            if camp!=me and bad and v-w>tol: E.append(f'{n} n\'est pas une bonne réponse : {w:.0f} → {v:.0f} % (« {L} »)')
            if camp==me and not bad and w-v>tol: E.append(f'{n} n\'est pas un bon coup : {w:.0f} → {v:.0f} % (« {L} »)')
            w=v
        if bad and w0-w<8: E.append(f'la preuve ne coûte rien : {w0:.0f} → {w:.0f} % (« {L} »)')
    return E
if __name__=='__main__':
    import chess.engine
    S={s['id']:s for s in json.load(open(sys.argv[2]))};L=json.load(open(sys.argv[1]));ok=0;E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
    for x in L:
        e=controle(x,S[x['id']]) or moteur(x,S[x['id']],E);ok+=not e
        if e: print(x['n'],' ; '.join(e))
    print(ok,'acceptés sur',len(L),'; manquants',[s['n'] for s in S.values() if s['id'] not in {x['id'] for x in L}])
    E.quit()
