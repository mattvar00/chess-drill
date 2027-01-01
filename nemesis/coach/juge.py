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
