import json,chess,collections,sys
V={1:1,2:3,3:3,4:5,5:9,6:0};N={1:'pion',2:'cav',3:'fou',4:'tour',5:'dame',6:'roi'}
def mat(b,me):return sum(V[p.piece_type]*(1 if p.color==me else -1) for p in b.piece_map().values())
def kind(b,m):
    me=b.turn;pc=b.piece_type_at(m.from_square);f=chess.square_file(m.to_square);c=b.copy();c.push(m);rel=lambda q:chess.square_rank(q) if me else 7-chess.square_rank(q)
    if b.is_castling(m):return 'roque'
    if b.is_capture(m):
        return 'reprise' if b.move_stack and False else 'prise %sx%s'%(N[pc],N[b.piece_type_at(m.to_square) or 1])
    if pc==1:
        hit=[c.piece_type_at(q) for q in c.attacks(m.to_square)&c.occupied_co[not me]]
        return 'pion '+('centre' if 2<=f<=4 else 'f' if f==5 else 'aile')+(' rupture' if 1 in hit else ' chasse' if hit else ' avance')
    return N[pc]+(' recul' if rel(m.to_square)<rel(m.from_square) else ' actif')+(' echec' if b.gives_check(m) else '')
def feat(x):
    b=chess.Board(x['fen']);me=b.turn;m=chess.Move.from_uci(x['uci']);T=[];c=b.copy();c.push(m);r=chess.Move.from_uci(x['rep'][0]['m']);be=chess.Move.from_uci(x['top'][0]['m'])
    T.append('joue '+kind(b,m));T.append('bon '+kind(b,be));T.append('punit '+kind(c,r));T.append('couple %s -> %s'%(kind(b,m).split(' ')[0],kind(b,be).split(' ')[0]))
    if x.get('menace') and x['top'][0]['w']-x['menace'][0]['w']>=10:
        T.append('menace existait')
        if x['menace'][0]['m']==x['rep'][0]['m']: T.append('MENACE IGNOREE')
    if c.is_capture(r):
        q=r.to_square;t=c.piece_type_at(q)
        if q==m.to_square:T.append('punition prend la piece jouee ('+N[m.promotion or b.piece_type_at(m.from_square)]+')')
        elif q in b.attacks(m.from_square) and q not in c.attacks(m.to_square):T.append('DEFENSE ABANDONNEE')
    d=c.copy();m0=mat(b,me)
    for u in x['rep'][0]['pv'][:7]:d.push_uci(u)
    L=mat(d,me)-m0;T.append('materiel '+('perdu' if L<=-1 else 'egal/gagne'))
    e=b.copy()
    for u in x['top'][0]['pv'][:7]:e.push_uci(u)
    if mat(e,me)-m0>=1:T.append('GAIN MANQUE')
    if L>-1 and mat(e,me)-m0<1:T.append('POSITIONNEL')
    if x['cadeau']>=8:T.append('apres son erreur')
    att=[q for q in chess.SquareSet(b.occupied_co[me]) if b.piece_type_at(q)>1 and b.piece_type_at(q)<6 and any((V[b.piece_type_at(a)] or 9)<V[b.piece_type_at(q)] for a in b.attackers(not me,q))]
    if att:
        T.append('piece attaquee');
        if m.from_square in att and not(be.from_square in att):T.append('JE SAUVE, il fallait contre-attaquer')
        if m.from_square not in att and be.from_square in att:T.append('JE LAISSE, il fallait bouger')
    if kind(b,be).startswith('pion') and 'aile' not in kind(b,be) and not kind(b,m).startswith('pion'):T.append('POUSSEE CENTRALE MANQUEE')
    if b.is_castling(be):T.append('ROQUE MANQUE')
    if b.is_capture(be) and not b.is_capture(m):T.append('PRISE MANQUEE')
    if b.is_capture(m) and not b.is_capture(be):T.append('PRISE A TORT')
    lt=b.peek() if b.move_stack else None
    return T
def load(w):
    L=[x for x in json.load(open('/home/user/w/out/%s.json'%w)) if x['loss2']>=6]
    for x in L:x['T']=feat(x)
    return L
if __name__=='__main__':
    A=load('moi')
    try:B=load('adv')
    except Exception:B=[]
    a=collections.Counter(t for x in A for t in set(x['T']));b=collections.Counter(t for x in B for t in set(x['T']));g=collections.defaultdict(set);cost=collections.Counter()
    for x in A:
        for t in x['T']:g[t].add(x['g']);cost[t]+=x['loss2']
    print(len(A),len(B))
    for t,n in a.most_common():
        if n>=12:print('%-46s %4d  adv %4d  parties %3d  cout moyen %.0f'%(t,n,b[t],len(g[t]),cost[t]/n))
