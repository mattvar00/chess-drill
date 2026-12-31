"""Une fiche de faits vérifiés pour chaque erreur : tout ce qu'un modèle de langue a le droit de dire."""
import json,random,re,chess,chess.engine,sys
NOM={1:'pion',2:'cavalier',3:'fou',4:'tour',5:'dame',6:'roi'};FEM={4,5};V={1:1,2:3,3:3,4:5,5:9,6:0}
FR=str.maketrans({'N':'C','B':'F','R':'T','Q':'D','K':'R'})
fr=lambda s:s if s.startswith('O') else s.translate(FR)
def san(b,m): return f"{b.fullmove_number}{'.' if b.turn else '…'}{fr(b.san(m))}"
def qui(c,me,t): return (('ta' if t in FEM else 'ton') if c==me else ('sa' if t in FEM else 'son'))+' '+NOM[t]
def mat(b,me): return sum(V[p.piece_type]*(1 if p.color==me else -1) for p in b.piece_map().values())
def fait(b,m,me):
    """Ce que fait un coup, lu sur l'échiquier."""
    p=b.piece_at(m.from_square);o=[];cap=b.piece_at(m.to_square)
    if b.is_en_passant(m): o.append('prend un pion en passant')
    elif cap: o.append(f"prend {qui(cap.color,me,cap.piece_type)} {chess.square_name(m.to_square)}")
    a=b.copy();a.push(m)
    if a.is_checkmate(): return o+['échec et mat']
    if a.is_check(): o.append('échec')
    if m.promotion: o.append('promotion')
    for s in a.attacks(m.to_square):
        q=a.piece_at(s)
        if q and q.color!=p.color and q.piece_type!=6 and (V[q.piece_type]>V[p.piece_type] or not a.attackers(q.color,s)): o.append(f"attaque {qui(q.color,me,q.piece_type)} {chess.square_name(s)}{'' if a.attackers(q.color,s) else ' (sans défense)'}")
    for s in chess.SquareSet(a.occupied_co[not p.color]):
        if a.is_pinned(not p.color,s) and not b.is_pinned(not p.color,s): o.append(f"cloue {qui(not p.color,me,a.piece_type_at(s))} {chess.square_name(s)}")
    if b.is_castling(m): o.append('roque')
    return o
def ligne(b,pv,me,n=9):
    c=b.copy();L=[];m0=mat(b,me)
    for m in pv[:n]:
        L.append(f"{san(c,m)} ({'toi' if c.turn==me else 'lui'}) : {', '.join(fait(c,m,me)) or 'coup calme'}");c.push(m)
    return L,mat(c,me)-m0,c
def bilan(x): return 'matériel égal' if x==0 else f"{'tu gagnes' if x>0 else 'tu perds'} l'équivalent de {abs(x)} pion{'s' if abs(x)>1 else ''}"
class Fiche:
    def __init__(s,e): s.e=e
    def ev(s,b,d=16,**k): return s.e.analyse(b,chess.engine.Limit(depth=d),**k)
    def cp(s,i,me): return i['score'].pov(me).score(mate_score=10000)
    def faire(s,f):
        b=chess.Board(f['fen']);me=b.turn;pl=b.parse_san(f['played']['san']);be=chess.Move.from_uci(f['best']['uci']);D={'coup joué':san(b,pl),'bon coup':san(b,be)}
        a=b.copy();a.push(pl);i=s.ev(a,18);pv=i['pv'];g=b.copy();g.push(be);j=s.ev(g,18)
        D['ce que fait le coup joué']=fait(b,pl,me) or ['coup calme'];D['ce que fait le bon coup']=fait(b,be,me) or ['coup calme']
        L,x,_=ligne(a,pv,me,8);D['punition']=L;D['bilan de la punition']=bilan(x+mat(a,me)-mat(b,me))
        D['après le bon coup']=ligne(g,j['pv'],me,5)[0]
        # les objections : prendre la pièce qui fait mal, à chacun de ses trois premiers coups
        O=[];c=a.copy()
        for k,m in enumerate(pv[:6]):
            if c.turn==me: c.push(m);continue
            c.push(m)
            for r in c.generate_legal_captures():
                if r.to_square!=m.to_square or (k+1<len(pv) and r==pv[k+1]): continue
                t=c.copy();t.push(r);z=s.ev(t,14);O.append(f"Et si tu prends par {san(c,r)} ? Il répond {fr(t.san(z['pv'][0])) if z.get('pv') else ''} : {', '.join(fait(t,z['pv'][0],me)) if z.get('pv') else ''}")
            for q in c.attackers(me,m.to_square):
                if c.is_pinned(me,q) and not any(r.from_square==q and r.to_square==m.to_square for r in c.legal_moves): O.append(f"Après {san(a if k==0 else c,m) if False else fr(b.san(pl)) and ''}{fr((lambda u:(u.pop(),u)[1])(c.copy()).san(m))}, {qui(me,me,c.piece_type_at(q))} {chess.square_name(q)} ne peut pas prendre : cloué{'e' if c.piece_type_at(q) in FEM else ''} sur ton roi")
        D['objections']=O[:4]
        # la même punition contre le bon coup : ce qui change
        if pv and pv[0] in g.legal_moves:
            t=g.copy();r=pv[0];u=s.ev(g,14,root_moves=[r]);D['le même premier coup contre le bon coup']=f"{san(g,r)} : {ligne(g,u['pv'],me,4)[0][1:] } ; ton avantage passe de {s.cp(i,me)/100:+.1f} (coup joué) à {s.cp(u,me)/100:+.1f}"
        # la position, avant
        k=b.king(me);E=[f"ton roi est en {chess.square_name(k)}{', pas encore roqué' if b.has_castling_rights(me) else ''}"]
        for sq,p in b.piece_map().items():
            if p.piece_type in(1,6): continue
            if not b.attackers(p.color,sq): E.append(f"{qui(p.color,me,p.piece_type)} {chess.square_name(sq)} n'est défendu{'e' if p.piece_type in FEM else ''} par rien")
            if b.is_pinned(p.color,sq): E.append(f"{qui(p.color,me,p.piece_type)} {chess.square_name(sq)} est cloué{'e' if p.piece_type in FEM else ''}")
            pa=[q for q in b.attackers(not p.color,sq) if V[b.piece_type_at(q)]<V[p.piece_type]]
            if pa: E.append(f"{qui(p.color,me,p.piece_type)} {chess.square_name(sq)} est attaqué{'e' if p.piece_type in FEM else ''} par {qui(not p.color,me,b.piece_type_at(pa[0]))} {chess.square_name(pa[0])}")
        D['position avant']=E;D['tes chances']=f"{f['played']['wp_before']:.0f} % avant, {f['played']['wp_after']:.0f} % après"
        P={True:[],False:[]}
        for sq,p in sorted(b.piece_map().items(),key=lambda x:-x[1].piece_type): P[p.color==me].append(fr(p.symbol().upper()) .replace('P','')+chess.square_name(sq))
        D['tes pièces']=' '.join(P[True]);D['ses pièces']=' '.join(P[False]);D['tu as les']='Blancs' if me else 'Noirs'
        return D
if __name__=='__main__':
    F=json.load(open('/tmp/F.json'));random.seed(31);G={}
    for f in F:
        if (f.get('good') is None or len(f['good'])<=3): G.setdefault(f['phase'],[]).append(f)
    S=random.sample(G['ouverture'],8)+random.sample(G['milieu de partie'],10)+random.sample(G['finale'],6)
    R=[]
    with chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish') as e:
        X=Fiche(e)
        for n,f in enumerate(S): R.append(dict(n=n+1,id=f['id'],fen=f['fen'],theme=f['theme'],phase=f['phase'],fiche=X.faire(f)))
    json.dump(R,open('fiches.json','w'),ensure_ascii=False,indent=1);print(json.dumps(R[0],ensure_ascii=False,indent=1));print(json.dumps(R[9]['fiche'],ensure_ascii=False,indent=1))
