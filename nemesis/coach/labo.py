"""Le labo du coach : il teste une raison au lieu de la deviner. Chaque appel est noté dans TRACE (matière première pour entraîner notre modèle).
  labo.py "FEN" essai "Bb7 fxe5"     joue ces coups, puis les 3 meilleures suites
  labo.py "FEN" humains              les coups que Maia et ma copie joueraient, ce que chacun coûte, et la réponse qui le punit
  labo.py "FEN" menace ["Bb7"]       s'il pouvait rejouer tout de suite, que ferait-il ?
  labo.py "FEN" meme "Bb7" "O-O"     la même réponse contre les deux coups, côte à côte. À lire, pas un contrôle : le bon coup résiste toujours
  labo.py "FEN" sans "Bb7" f7        la punition tient-elle encore si cette pièce n'est pas là ?
"""
import json,os,sys,io,contextlib,chess,chess.engine,numpy as np
from fiche import fait,mat
wp=lambda c:100/(1+np.exp(-0.00368208*c)); PROF=int(os.environ.get('PROF',18))
class Labo:
    def __init__(s,fen,e): s.b=chess.Board(fen); s.me=s.b.turn; s.e=e
    def an(s,b,n=1,r=None,d=PROF):
        i=s.e.analyse(b,chess.engine.Limit(depth=d),multipv=n,**({'root_moves':r} if r else {})); return i if isinstance(i,list) else [i]
    def w(s,i): return float(wp(i['score'].pov(s.me).score(mate_score=10000)))
    def joue(s,b,t):
        b=b.copy()
        for x in t.replace('…','').split(): b.push_san(x)
        return b
    def ligne(s,b,pv,n=8):
        c=b.copy(); [c.push(m) for m in pv[:n]]; return f"{b.variation_san(pv[:n])} | matériel {mat(b,s.me):+d} puis {mat(c,s.me):+d}"
    def essai(s,t='',n=3):
        b=s.b.copy()
        for x in t.replace('…','').split():
            m=b.parse_san(x); print(f"{'' if b.turn else '…'}{b.san(m)} ({'toi' if b.turn==s.me else 'lui'}) : {', '.join(fait(b,m,s.me)) or 'ne prend et n’attaque rien'}"); b.push(m)
        if b.is_game_over(): return print('fini',b.result())
        print('au trait :','toi' if b.turn==s.me else 'lui')
        for i in s.an(b,n): print(f"{s.w(i):.0f} % pour toi |",s.ligne(b,i['pv']))
    def humains(s):
        from copie import coups,MAIA,MOI
        A=dict(coups(MAIA,s.b)); M=dict(coups(MOI,s.b)); w0=s.w(s.an(s.b)[0])
        for m in sorted(A,key=lambda m:-max(A[m],M[m]))[:6]:
            i=s.an(s.b,r=[m])[0]; pv=i['pv']; p=w0-s.w(i); c=s.b.copy(); c.push(m)
            print(f"{s.b.san(m)} : toi {M[m]:.0%}, ton niveau {A[m]:.0%} |",'tient' if p<5 else f"coûte {p:.0f}",'| réponse',c.san(pv[1]) if len(pv)>1 else '-',':',', '.join(fait(c,pv[1],s.me)) if len(pv)>1 else '')
    def menace(s,t=''):
        b=s.joue(s.b,t)
        if b.turn!=s.me: b2=b
        else:
            if b.is_check(): return print('tu es en échec : la menace est déjà là')
            b2=b.copy(); b2.push(chess.Move.null())
        i=s.an(b2)[0]; now=s.an(b)[0]; print(f"s'il joue maintenant : {s.ligne(b2,i['pv'])} | {s.w(i):.0f} % pour toi, contre {s.w(now):.0f} % si la partie suit son cours")
    def meme(s,mal,bon):
        a=s.joue(s.b,mal); g=s.joue(s.b,bon); i=s.an(a)[0]; r=i['pv'][0]; print('contre',mal,':',s.ligne(a,i['pv']),f"| {s.w(i):.0f} %")
        if r not in g.legal_moves: return print('contre',bon,':',a.san(r),'n’est plus possible : c’est une vraie différence')
        j=s.an(g,r=[r])[0]; print('contre',bon,':',s.ligne(g,j['pv']),f"| {s.w(j):.0f} %")
    def sans(s,mal,case):
        q=chess.parse_square(case); p=s.b.piece_at(q)
        if not p or p.piece_type==chess.KING: return print('pas de pièce à retirer en',case)
        a=s.joue(s.b,mal); i=s.an(a)[0]; r=i['pv'][0]; c=a.copy()
        if c.piece_at(q)!=p: return print('cette pièce a déjà bougé ou disparu')
        c.remove_piece_at(q)
        if not c.is_valid() or r not in c.legal_moves: return print('position impossible sans elle : essai non concluant')
        g=c.copy(); best=s.an(c)[0]; j=s.an(c,r=[r])[0]; print(f"avec : {a.san(r)} gagne, {mat(s.joue(a,''),s.me):+d} puis {s.ligne(a,i['pv'])}"); print(f"sans la pièce {case} : {s.ligne(c,j['pv'])} ; son meilleur coup devient {c.san(best['pv'][0])}"); print('→',"cette pièce n’y est pour rien" if best['pv'][0]==r else "la punition change : cette pièce compte")
if __name__=='__main__':
    a=sys.argv[1:]; f=io.StringIO()
    with chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish') as e:
        e.configure({'Threads':1,'Hash':128}); L=Labo(a[0],e)
        try:
            with contextlib.redirect_stdout(f): getattr(L,a[1])(*a[2:])
        except Exception as x: f.write(f'impossible : {x}\n')
    print(f.getvalue(),end='')
    if os.environ.get('TRACE'): open(os.environ['TRACE'],'a').write(json.dumps(dict(fen=a[0],outil=a[1],args=a[2:],sortie=f.getvalue()),ensure_ascii=False)+'\n')
