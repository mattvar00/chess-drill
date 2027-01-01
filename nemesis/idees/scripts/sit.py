import json,chess,collections,statistics as S
P=[p for p in json.load(open('/home/user/w/data/parties.json')) if p['cadence']=='rapid']
V={1:1,2:3,3:3,4:5,5:9,6:99}
D=collections.defaultdict(lambda:([],[]))
for p in P:
    b=chess.Board();w=p['chances'];white=p['couleur']=='blancs';prev=None;prevmoves={0:None,1:None}
    for i,s in enumerate(p['coups'].split()):
        m=b.parse_san(s);n=i//2+1
        if 7<=n<=26 and i+1<len(w) and w[i] is not None and w[i+1] is not None:
            me=b.turn;sg=1 if me else -1;loss=max(0,(w[i]-w[i+1])*sg);wb=w[i] if me else 100-w[i];k=0 if me==white else 1
            pc=b.piece_type_at(m.from_square);cap=b.is_capture(m);chk=b.gives_check(m);K=b.king(me);OK=b.king(not me);castled=chess.square_file(K) in(6,7,2,1,0) and chess.square_rank(K)==(0 if me else 7)
            home=K==(chess.E1 if me else chess.E8);f=chess.square_file(m.to_square);rel=lambda q:chess.square_rank(q) if me else 7-chess.square_rank(q)
            T=['tous','piece:'+chess.piece_name(pc),'prise' if cap else 'echec' if chk else 'calme']
            T.append('avant:%s'%('<25' if wb<25 else '25-45' if wb<45 else '45-55' if wb<55 else '55-75' if wb<75 else '>75'))
            gift=(w[i-1]-w[i])*-sg if w[i-1] is not None else 0
            # gift>0 = the opponent just erred
            if gift>=8:T.append('il vient de se tromper')
            if home:T.append('roi au centre')
            if home and n>=10:T.append('roi au centre apres c10')
            L=b.peek();lc=b.piece_type_at(L.to_square)
            if prev: T.append('il vient de prendre')
            att=[q for q in chess.SquareSet(b.occupied_co[me]) if b.piece_type_at(q) in(2,3,4,5) and any(V[b.piece_type_at(a)]<V[b.piece_type_at(q)] for a in b.attackers(not me,q))]
            if att:
                T.append('piece attaquee par moins cher')
                if m.from_square in att: T.append('  ..je la bouge'+(' en reculant' if rel(m.to_square)<rel(m.from_square) else ' en avant')+(' prise' if cap else ''))
                else: T.append('  ..je la laisse')
            if lc==1 and not prev: T.append('il vient de pousser un pion')
            if pc==1 and not cap:
                side='centre' if f in(2,3,4) else 'f' if f==5 else 'aile roi g/h' if f>5 else 'aile dame a/b'
                T.append('pousse pion '+side)
                c=b.copy();c.push(m)
                if any(c.piece_type_at(q)==1 for q in c.attacks(m.to_square)&c.occupied_co[not me]): T.append('pousse=rupture/tension '+side)
                if b.attackers(me,m.from_square) is not None and any(b.piece_type_at(q)==1 for q in b.attacks(m.from_square)&b.occupied_co[not me]): T.append('pousse qui ferme la tension')
                if castled and abs(f-chess.square_file(K))<=1: T.append('pousse pion devant mon roi')
            if cap:
                vt=b.piece_type_at(m.to_square) or 1
                T.append('prise %s x %s'%(chess.piece_name(pc),chess.piece_name(vt)))
                if prev and prev==m.to_square: T.append('reprise')
                else: T.append('prise initiee')
            if pc in(2,3) and not cap and rel(m.to_square)<rel(m.from_square):T.append('recul cav/fou')
            if pc==2 and chess.square_file(m.to_square) in(0,7):T.append('cavalier au bord')
            if prevmoves[me]==m.from_square:T.append('meme piece deux fois de suite')
            if b.is_castling(m):T.append('roque')
            q_on=bool(b.pieces(5,me) and b.pieces(5,not me));T.append('dames' if q_on else 'sans dames')
            # tension : un de mes pions peut prendre un pion
            ten=any(b.is_capture(x) and b.piece_type_at(x.from_square)==1 and b.piece_type_at(x.to_square)==1 for x in b.generate_legal_captures())
            if ten:T.append('tension pions, '+('prend' if pc==1 and cap else 'garde/autre'))
            op=b.copy();
            if home and pc==1 and not cap:T.append('pion, roi au centre')
            for t in T:D[t][k].append(loss)
        prevmoves[b.turn]=m.to_square
        prev=m.to_square if b.is_capture(m) else None
        b.push(m)
r=[]
for t,(a,c) in D.items():
    if len(a)<60 or len(c)<60:continue
    d=S.mean(a)-S.mean(c);se=(S.pvariance(a)/len(a)+S.pvariance(c)/len(c))**.5
    r.append((d*len(a)/488,t,len(a),len(c),S.mean(a),S.mean(c),d/se,sum(x>=8 for x in a)/len(a)*100,sum(x>=8 for x in c)/len(c)*100))
for x in sorted(r,reverse=True):print('%+.2f/partie %-42s n %5d %5d  perte %.2f %.2f z %+.1f  err%% %.0f %.0f'%x)
