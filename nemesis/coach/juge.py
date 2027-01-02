"""Un juge qui ne connaît pas l'app : il relit les phrases affichées et teste chaque affirmation avec Stockfish, plus profond que l'app.
    python3 juge.py sortie.json cle_ko cle_ok   (sortie.json vient de app/scripts/explications.ts ; « ko ok » : avant, « ko2 ok2 » : après)
Il compte les affirmations fausses, et les reprises évidentes laissées sans réponse. Une affirmation qu'il ne sait pas lire n'est pas comptée."""
import json,logging,os,re,sys,chess,chess.engine
from concurrent.futures import ThreadPoolExecutor
logging.disable(logging.WARNING)
V={1:1,2:3,3:3,4:5,5:9,6:0};NOM={'pion':1,'cavalier':2,'fou':3,'tour':4,'dame':5,'roi':6};D=int(os.environ.get('PROF',20))
wp=lambda c:100/(1+2.718281828459045**(-0.00368208*c))
mat=lambda b,c:sum(V[p.piece_type]*(1 if p.color==c else -1) for p in b.piece_map().values())
COUP=r"…?((?:O-O-O|O-O|[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](?:=[NBRQ])?)[+#]?)"
class Juge:
    def __init__(s,e): s.e=e;s.m={}
    def an(s,b,d=D):
        k=(b.fen(),d)
        if k not in s.m: s.m[k]=s.e.analyse(b,chess.engine.Limit(depth=d))
        return s.m[k]
    def w(s,b,me): 
        if b.is_checkmate(): return 0 if b.turn==me else 100
        return wp(s.an(b)['score'].pov(me).score(mate_score=10000))
    def suite(s,b,me):
        """Le matériel au fil de la meilleure suite, lu aux moments calmes, prolongée une fois."""
        m0=mat(b,me);c=b.copy();R=[]
        for _ in range(2):
            if c.is_game_over(): break
            pv=s.an(c).get('pv',[])[:10]
            for i,x in enumerate(pv):
                t=c.is_capture(x);c.push(x)
                if not t and not c.is_check(): R.append(mat(c,me)-m0)
        return R
    def perte(s,b,mv,me):
        c=b.copy();c.push(mv);d=mat(c,me)-mat(b,me);R=s.suite(c,me);return [d+x for x in R] or [d]
def passe(b):
    if b.is_check(): return None
    c=b.copy();c.push(chess.Move.null());return c
PTS={'dame':9,'tour':5,'pièce':3,'qualité':2,'pion':1};NB={'un':1,'une':1,'la':1,'deux':2,'trois':3,'quatre':4}
pts=lambda t:sum(NB[n]*next(v for k,v in PTS.items() if w.startswith(k)) for n,w in re.findall(r'\b(une?|la|deux|trois|quatre) (dames?|tours?|pièces?|qualité|pions?)',t))
def raisons(J,x,b,a,pl,g,f,me,ko):
    """Les raisons de position (app/src/core/change.ts) : chacune relue plus profond, et fausse dans la suite du bon coup."""
    K=' '.join(x[ko]);T=[]
    if f is None and J.an(a).get('pv'): f=a.copy();f.push(J.an(a)['pv'][0])
    def suite(mv):
        """Les positions calmes de la suite, prolongée deux fois."""
        c=b.copy();c.push(mv);R=[]
        for _ in range(2):
            if c.is_game_over(): break
            for u in J.an(c).get('pv',[])[:9]:
                t=c.is_capture(u);c.push(u)
                if not t and not c.is_check(): R.append(c.copy())
        return R or [c]
    B=suite(pl);G=suite(g);hit=lambda P,L:sum(map(P,L[-4:]))*2>=len(L[-4:]);both=lambda n,P:T.append((n,hit(P,B) and not hit(P,G),K)); miss=lambda n,P:T.append((n,hit(P,G) and not hit(P,B),K))
    med=lambda L:sorted(mat(c,me) for c in L[-3:])[len(L[-3:])//2]
    q=re.search(r'tu as (.+?) de moins qu\'avec le bon coup(?:, contre ([^.]+))?',K)
    if q: d=pts(q[1])-pts(q[2] or '');r=med(G)-med(B);T.append(('en moins',r>=max(1,d*.5),f'{K} [dit {d}, mesuré {r}]'))
    q=re.search(r'Il menace (?:de gagner .+ en (\w\d)|mat en (\w\d)|de te mater)',K)
    if q and f:
        c=passe(f);ok=False;v=q[1] or q[2]
        if c: ok=any(J.w(f,me)-J.w(d,me)>=10 for u in c.legal_moves if not v or u.to_square==chess.parse_square(v) for d in [(lambda z:(z.push(u),z)[1])(c.copy())]) if v else J.w(c,me)<2
        T.append(('menace',ok,K))
    if 'Il menaçait déjà' in K:
        c=passe(b);ok=False
        if c and c.is_legal(f.peek()): c.push(f.peek());ok=J.w(b,me)-J.w(c,me)>=.4*(J.w(b,me)-J.w(a,me))
        T.append(('déjà',ok,K))
    nu=lambda c:not(c.knights|c.bishops|c.rooks|c.queens)
    def dame(mv,camp):
        c=b.copy();c.push(mv)
        for _ in range(2):
            for u in J.an(c).get('pv',[])[:14] if not c.is_game_over() else []:
                if u.promotion and c.turn==camp: return True
                c.push(u)
        return False
    if 'finale de pions est perdue' in K: T.append(('finale',hit(nu,B) and J.w(a,me)<25,K))
    if 'finale de pions est seulement nulle' in K: T.append(('finale',hit(nu,B) and 40<J.w(a,me)<60,K))
    if re.search(r'Son pion \w va à dame',K): T.append(('dame',dame(pl,not me),K))
    if re.search(r'amener ton pion \w à dame',K): T.append(('dame ratée',dame(g,me) and not dame(pl,me),K))
    if 'ce n\'est plus que nulle' in K: T.append(('nulle',35<J.w(a,me)<62,K))
    if 'mieux : un mat' in K: T.append(('mat',J.an(b)['score'].pov(me).is_mate() and J.an(b)['score'].pov(me).mate()>0,K))
    def passe_(c,s,camp):
        r=chess.square_rank(s);return not any(abs(chess.square_file(p)-chess.square_file(s))<=1 and (chess.square_rank(p)>r if camp else chess.square_rank(p)<r) for p in c.pieces(chess.PAWN,not camp))
    col_=lambda n,camp:lambda c:any(chess.square_file(s)==n and passe_(c,s,camp) for s in c.pieces(chess.PAWN,camp))
    q=re.search(r'Son pion ([a-h])\d est passé',K)
    if q: both('pion passé',col_(ord(q[1])-97,not me))
    q=re.search(r'te faire un pion passé en ([a-h])',K)
    if q: miss('pion passé',col_(ord(q[1])-97,me))
    roc=lambda camp:lambda c:not c.has_castling_rights(camp) and chess.square_file(c.king(camp)) in(2,3,4,5)
    if 'ne pourra plus roquer' in K and re.search(r'(^|\. )Ton roi ne pourra',K): both('roque',roc(me))
    if 'l\'empêcher de roquer' in K: miss('roque',roc(not me))
    paire=lambda camp:lambda c:len(c.pieces(chess.BISHOP,camp))==2 and len(c.pieces(chess.BISHOP,not camp))<2
    if 'Il garde ses deux fous' in K: both('deux fous',paire(not me))
    if 'garder tes deux fous' in K: miss('deux fous',paire(me))
    P_=lambda c,t,camp:c.pieces(t,camp);rg=lambda s,camp:chess.square_rank(s)+1 if camp else 8-chess.square_rank(s);C='abcdefgh'.index
    def poste(t,s,camp): # la pièce est en s, gardée par un pion, et aucun pion adverse ne peut la chasser
        return lambda c:s in P_(c,t,camp) and any(c.piece_type_at(y)==1 for y in c.attackers(camp,s)) and not any(abs(chess.square_file(y)-chess.square_file(s))==1 and rg(y,not camp)<rg(s,not camp) for y in P_(c,1,not camp))
    sansp=lambda n,camp:lambda c:not any(chess.square_file(y)==n and rg(y,camp)<=4 for y in P_(c,1,camp)) and abs(chess.square_file(c.king(camp))-n)<=1
    iso=lambda n,camp:lambda c:any(chess.square_file(y)==n for y in P_(c,1,camp)) and not any(abs(chess.square_file(y)-n)==1 for y in P_(c,1,camp))
    deux=lambda n,camp:lambda c:iso(n,camp)(c) and sum(chess.square_file(y)==n for y in P_(c,1,camp))>1
    la=lambda t,s,camp:lambda c:s in P_(c,t,camp)
    centre=lambda camp:lambda c:all(any(chess.square_file(y)==n and rg(y,camp)>=4 for y in P_(c,1,camp)) for n in(3,4))
    sq=chess.parse_square
    # (phrase, nom, test, 1 si c'est le bon coup qui l'obtient)
    for rx,n,F,rate in [(r"Son (cavalier|fou) s'installe en (\w\d)",'poste',lambda q:poste(NOM[q[1]],sq(q[2]),not me),0),(r'installer ton (cavalier|fou) en (\w\d)','poste',lambda q:poste(NOM[q[1]],sq(q[2]),me),1),
        (r'plus de pion devant lui sur la colonne (\w)','abri',lambda q:sansp(C(q[1]),me),0),(r'ouvrir la colonne (\w) sur son roi','abri',lambda q:sansp(C(q[1]),not me),1),
        (r'Ton pion (\w)\d est isolé','isolé',lambda q:iso(C(q[1]),me),0),(r'pion isolé en (\w)','isolé',lambda q:iso(C(q[1]),not me),1),(r'pions de la colonne (\w) sont doublés','doublés',lambda q:deux(C(q[1]),me),0),(r'pions doublés et isolés en (\w)','doublés',lambda q:deux(C(q[1]),not me),1),
        (r'Sa tour entre chez toi, en (\w\d)','tour',lambda q:la(4,sq(q[1]),not me),0),(r'faire entrer ta tour en (\w\d)','tour',lambda q:la(4,sq(q[1]),me),1),(r'T(?:on|a) (\w+) (\w\d) n\'est toujours pas sorti','maison',lambda q:la(NOM[q[1]],sq(q[2]),me),0),
        (r'T(?:on|a) (\w+) (\w\d) est enfermé','enfermé',lambda q:la(NOM[q[1]],sq(q[2]),me),0),(r'enfermer s(?:on|a) (\w+) (\w\d)','enfermé',lambda q:la(NOM[q[1]],sq(q[2]),not me),1),(r'Il tient tout le centre','centre',lambda q:centre(not me),0),(r'tenir tout le centre','centre',lambda q:centre(me),1),
        (r'Son roi passe et entre','roi',lambda q:lambda c:rg(c.king(not me),me)<=4,0),(r'faire entrer ton roi','roi',lambda q:lambda c:rg(c.king(me),not me)<=4,1)]:
        q=re.search(rx,K)
        if q: (miss if rate else both)(n,F(q))
    q=re.search(r'(?:Ta|Ton) (\w+) ne garde plus ([a-h]\d), et il',K)
    if q and f: z=passe(b);z and z.push(f.peek()) if z and z.is_legal(f.peek()) else None;T.append(('ne garde plus',bool(b.attackers(me,chess.parse_square(q[2]))-f.attackers(me,chess.parse_square(q[2]))),K))
    q=re.search(r'Ça commence au (\d+)er? coup : en (\w\d)|Ça commence au (\d+)e coup : en (\w\d)',K)
    if q:
        try:
            c=chess.Board();H=[chess.Move.from_uci(u) for u in x['hist']];i=2*(int(q[1] or q[3])-1)+(me==chess.BLACK)
            for u in H[:i]: c.push(u)
            u=H[i];good=chess.square_name(u.to_square)==(q[2] or q[4]);z=b.copy(stack=False);p=z.remove_piece_at(u.to_square);z.set_piece_at(u.from_square,p);r=f.peek();garde=re.search(r'ne garde plus ([a-h]\d)',K[q.start():])
            fait=u.from_square in z.attackers(me,chess.parse_square(garde[1])) and u.to_square not in b.attackers(me,chess.parse_square(garde[1])) if garde else True
            n=z.is_valid() and z.is_legal(pl)
            if n: z.push(pl);n=z.is_legal(r)
            if n: z.push(r)
            T.append(('coup d\'avant',bool(good and fait and (not n or J.w(z,me)-J.w(f,me)>=.35*(J.w(b,me)-J.w(a,me)))),K))
        except Exception as e: T.append(('coup d\'avant',False,f'{K} {e!r}'))
    return T
def juge(J,x,ko,ok):
    b=chess.Board(x['fen']);me=b.turn;pl=b.parse_san(x['coup']);a=b.copy();a.push(pl);T=[];K=' '.join(x[ko]);O=' '.join(x[ok]);wb=J.w(b,me)
    r=None;q=re.search(r'Il répond '+COUP,K)
    if q:
        try: r=a.parse_san(q[1])
        except Exception: T.append(('coup',False,q[0]))
    g=None;q=re.search(COUP,re.sub(r'^Il menaçait .*?\. ','',O))
    if q:
        try: g=b.parse_san(q[1])
        except Exception: pass
    if g is None: g=J.an(b)['pv'][0]
    f=None
    if r: f=a.copy();f.push(r);T.append(('réponse',J.w(f,me)<=J.w(a,me)+5,K.split('.')[0]))
    bad=J.perte(b,pl,me);good=J.perte(b,g,me);fin=lambda R:max(R[-3:]) # la perte tient encore au bout
    # « tu perds X » : encore perdu au bout, et le bon coup l'évite. Dans une reprise, c'est la reprise qu'on suit
    P=[p for p in re.split(r'(?<=[.?]) ',K)]
    for p in P:
        if re.search(r'[Tt]u perds (?!un temps)',p) and not re.search(r'suit, et|Avec |Si tu reprends|reprends avec',p): T.append(('perte',fin(bad)<=-1 and fin(good)-fin(bad)>=1,f'{p} [{bad} / {good}]'))
        if 'Rien ne se perd tout de suite' in p: T.append(('rien perdu',min(bad[:3])>-1 or min(good[:3])<=min(bad[:3]),p))
        if re.search(r'Tu avais mieux : gagner',p): T.append(('gain raté',min(good[-3:])>=1,f'{p} [{good}]'))
    def attaque(pos,sq,camp):
        """Vraie menace : la pièce venue en sq prend quelque chose si l'autre passe, et ça paie."""
        c=passe(pos)
        if c is None: return None
        u=J.an(c)['pv'][0] if not c.is_game_over() and J.an(c).get('pv') else None;gain=(J.w(pos,me)-J.w(c,me))*(1 if camp!=me else -1)
        return bool(u and u.from_square==sq and c.is_capture(u) and gain>=5)
    if f and re.search(r'attaque|cloue',P[0]):
        v=attaque(f,r.to_square,not me);rep=any(m.to_square==r.to_square for m in f.legal_moves) and J.an(f)['pv'] and J.an(f)['pv'][0].to_square==r.to_square
        if rep: v=False
        if v is not None: T.append(('attaque',v,P[0]))
    # la reprise évidente : chaque façon de reprendre est-elle mauvaise ?
    L=[m for m in f.legal_moves if m.to_square==r.to_square and f.is_capture(m)] if f and a.is_capture(r) else [];W=[]
    for m in L: c=f.copy();c.push(m);W.append(J.w(c,me))
    dit=bool(re.search(r'[Rr]epren|Avec t',K));piege=bool(L) and all(wb-w>=8 for w in W)
    if re.search(r'Si tu reprends|Tu reprends avec|Reprendre ne suffit',K): T.append(('reprise',piege,K))
    if O:
        o=b.copy();o.push(g)
        if 'u gagnes' in O or re.search(r' gagne (un|la|deux|trois)',O): T.append(('gain',min(good[-3:])>=1,f'{O} [{good}]'))
        if re.search(r'attaque|cloue',O) and not O.startswith('Il menaçait') and 'attaquait' not in O:
            v=attaque(o,g.to_square,me)
            if v is not None and not v: v=any(y.from_square==g.to_square and o2.is_capture(y) for o2,y in [(lambda z:(z,J.an(z)['pv'][0]))((lambda z:(z.push(J.an(o)['pv'][0]),z)[1])(o.copy()))]) if J.an(o).get('pv') else v
            if v is not None: T.append(('bon attaque',v,O))
        n=re.search(r'(?:défend|garde) t(?:on|a) \w+ ([a-h][1-8])',O)
        if n:
            c=passe(b);sq=chess.parse_square(n[1]);z=a.copy();pris=False
            for u in J.an(a).get('pv',[])[:6]: pris|=z.turn!=me and u.to_square==sq;z.push(u)
            if c is not None: T.append(('défend',pris or J.an(c)['pv'][0].to_square==sq,O))
        if 'tient la position' in O: T.append(('tient',J.w(b,me)>=45,O))
    T+=raisons(J,x,b,a,pl,g,f,me,ko)
    return dict(id=x['id'],t=T,piege=piege,dit=dit)
if __name__=='__main__':
    L=json.load(open(sys.argv[1]));V2=sys.argv[2:] or ['ko','ok','ko2','ok2'];N=4
    def lot(i):
        with chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish') as e:
            J=Juge(e);return [[juge(J,x,V2[k],V2[k+1]) for k in range(0,len(V2),2)] for x in L[i::N]]
    with ThreadPoolExecutor(N) as p: R=sum(p.map(lot,range(N)),[])
    for k in range(len(V2)//2):
        S=[r[k] for r in R];A=[t for s in S for t in s['t']];F=[(s['id'],*t) for s in S for t in s['t'] if not t[1]];C={}
        for t in A: c=C.setdefault(t[0],[0,0]);c[0]+=not t[1];c[1]+=1
        print('==',V2[2*k],':',len(F),'fausses sur',len(A),'affirmations ;',sum(any(not t[1] for t in s['t']) for s in S),'textes sur',len(S),'en ont une ; reprise évidente mauvaise',sum(s['piege'] for s in S),'fois, expliquée',sum(s['piege'] and s['dit'] for s in S),'|',' '.join(f'{a} {x}/{y}' for a,(x,y) in C.items()))
        if os.environ.get('VOIR'): [print('  ',*f) for f in F]
