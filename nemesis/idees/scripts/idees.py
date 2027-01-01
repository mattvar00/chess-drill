import sys,chess,collections;sys.path.insert(0,'/home/user/w')
from cls import load,kind,V,mat
def sq(x):
    b=chess.Board(x['fen']);me=b.turn;m=chess.Move.from_uci(x['uci']);c=b.copy();c.push(m);r=chess.Move.from_uci(x['rep'][0]['m']);be=chess.Move.from_uci(x['top'][0]['m'])
    return b,me,m,c,r,be
def att_by(c,mv,col):
    """pieces de col (pas pions) attaquees par la piece qui vient d'aller en mv.to"""
    d=c.copy();d.push(mv);return [q for q in d.attacks(mv.to_square)&d.occupied_co[col] if d.piece_type_at(q) in(2,3,4,5)],d
def ideas(x):
    b,me,m,c,r,be=sq(x);o=[];pt=b.piece_type_at(m.from_square);bt=b.piece_type_at(be.from_square);rt=c.piece_type_at(r.from_square);L=V[pt]
    bcap=b.is_capture(be);mcap=b.is_capture(m);rcap=c.is_capture(r);th=x.get('menace');menace=bool(th) and x['top'][0]['w']-th[0]['w']>=8 and th[0]['m']==x['rep'][0]['m']
    if bt==1 and not bcap:
        h,_=att_by(b,be,not me)
        if h:o.append('1 chasse manquee (pion)')
        if 2<=chess.square_file(be.to_square)<=4:o.append('4 poussee centrale manquee' + ('' if h else ' sans chasse'))
        if chess.square_file(be.to_square)==5:o.append('4b poussee f manquee')
        if not h:o.append('4c poussee manquee toute')
    if rt==1 and not rcap:
        h,d=att_by(c,r,me)
        if h:
            o.append('2 ma piece se fait chasser par un pion')
            if m.to_square in h:o.append('2a ..la piece que je viens de jouer')
            elif menace:o.append('2b ..deja menace avant')
    if pt==1 and not mcap and 2<=chess.square_file(m.to_square)<=4:
        hit=c.attacks(m.to_square)&c.occupied_co[not me]
        if any(c.piece_type_at(q)==1 for q in hit):o.append('3 rupture centrale a tort')
        o.append('3b poussee centrale a tort')
    if pt==1:o.append('3c coup de pion a tort')
    if rcap and r.to_square!=m.to_square and r.to_square in b.attacks(m.from_square) and r.to_square not in c.attacks(m.to_square):o.append('5 defense abandonnee')
    if rcap and rt==2 and c.piece_type_at(r.to_square)==3:
        o.append('6 son cavalier prend mon fou')
        if r.to_square!=m.to_square:o.append('6a ..fou laisse en prise du cavalier')
    if rcap and rt==3 and c.piece_type_at(r.to_square)==2 and r.to_square!=m.to_square:o.append('6b son fou prend mon cavalier')
    if mcap and not bcap:
        o.append('7 prise a tort')
        if rcap and r.to_square==m.to_square:
            o.append('7a ..il reprend en mieux')
            if pt==1:o.append('7b ..pion')
            if pt in(2,3):o.append('7c ..piece')
    if menace:
        o.append('8 menace deja la')
        o.append('8a ..menace = prise' if rcap else '8b ..menace calme')
    if bcap and not mcap:
        o.append('11 prise manquee')
        if bt in(2,3) and b.piece_type_at(be.to_square) in(2,3):o.append('11a echange de piece mineure manque')
    if pt==5 and not mcap:
        o.append('14 coup de dame a tort')
        h,_=att_by(c,r,me)
        if m.to_square in h:o.append('14a ..dame attaquee avec gain de temps')
    h,_=att_by(c,r,me)
    if len(h)>=2 or (c.gives_check(r) and h):o.append('15 attaque double')
    if not rcap and h and pt!=1 and m.to_square in h:o.append('16 la piece jouee est attaquee aussitot')
    if x['cadeau']>=8:o.append('9 son erreur non punie')
    if b.is_castling(be):o.append('10 roque manque')
    if pt==4 and not mcap:o.append('17 coup de tour a tort')
    if pt in(2,3) and not mcap and bt in(2,3) and not bcap and be.from_square!=m.from_square:o.append('18 mauvaise piece mineure')
    if bt==be.from_square:pass
    if x['n']<=12 and False:pass
    home=b.king(me)==(4 if me else 60)
    if home and x['n']>=9 and not b.is_castling(m):o.append('19 roi encore au centre')
    f=chess.square_file(m.to_square);K=b.king(me)
    if pt==1 and not home and abs(f-chess.square_file(K))<=1 and not mcap:o.append('20 pion devant mon roi')
    if bt in(2,3) and not bcap and (chess.square_rank(be.to_square)<chess.square_rank(be.from_square))==me and chess.square_rank(be.to_square)!=chess.square_rank(be.from_square):
        o.append('21 recul manque')
        if not any(b.attackers(not me,be.from_square)):o.append('21a ..recul sans etre attaque')
    return o
if __name__=='__main__':
    A=load('moi');B=load('adv')
    print(len(A),len(B));ca=collections.defaultdict(list);cb=collections.defaultdict(list)
    for L,c in((A,ca),(B,cb)):
        for x in L:
            for t in ideas(x):c[t].append(x)
    for t in sorted(ca,key=lambda t:(int(''.join(ch for ch in t.split(' ')[0] if ch.isdigit())),t)):
        a,b=len(ca[t]),len(cb[t]);print('%-46s moi %4d adv %4d z %+.1f  parties %3d  perte/partie %.2f vs %.2f'%(t,a,b,(a-b)/max(1,(a+b))**.5,len({x['g'] for x in ca[t]}),sum(x['loss2'] for x in ca[t])/488,sum(x['loss2'] for x in cb[t])/488))
