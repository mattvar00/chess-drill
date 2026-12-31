"""Mes parties : chacun de mes coups devient un exemple.
    python parties.py --user matt_chess00 --out d/            (toutes mes archives Chess.com, rapides et blitz)
    python parties.py --games parties.json --out d/           (hors ligne : [{id,date,w,elo,opp,sans}])"""
import argparse,json,time
from pathlib import Path
import chess,numpy as np
def tok(b):
    """Une position en 64 cases × 12 pièces, toujours vue du camp qui joue."""
    if b.turn==chess.BLACK: b=b.mirror()
    t=np.zeros((64,12),np.uint8)
    for s,p in b.piece_map().items(): t[s,p.piece_type-1+(0 if p.color else 6)]=1
    return t
PR={5:0,4:1,3:2,2:3}
def idx(m,black):
    f,t=m.from_square,m.to_square
    if black: f^=56; t^=56
    return 4096+32*(f&7)+4*(t&7)+PR[m.promotion] if m.promotion else f*64+t
def hist8(h): h=h[-8:]; return np.concatenate([h[0]]*(8-len(h))+h,1)
def chesscom(user,mois='',cadences=('rapid','blitz')):
    """`mois` : à partir de ce mois (AAAA-MM)."""
    import io,requests,chess.pgn
    S=requests.Session(); S.headers['User-Agent']='chess-drill/2.0 (github.com/mattvar00/chess-drill)'
    def get(u):
        for i in range(5):
            r=S.get(u,timeout=60)
            if r.ok: return r.json()
            time.sleep(2*(i+1))
        r.raise_for_status()
    out=[]
    for a in get(f'https://api.chess.com/pub/player/{user}/games/archives')['archives']:
        if a[-7:].replace('/','-')<mois: continue
        for g in get(a).get('games',[]):
            if g.get('rules')!='chess' or g.get('time_class') not in cadences or not g.get('pgn'): continue
            w=g['white']['username'].lower()==user.lower(); me,op=(g['white'],g['black']) if w else (g['black'],g['white']); p=chess.pgn.read_game(io.StringIO(g['pgn'])); b=p.board(); s=[]
            for m in p.mainline_moves(): s.append(b.san(m)); b.push(m)
            out.append(dict(id=g['url'].split('/')[-1],date=time.strftime('%Y-%m-%dT%H:%M',time.gmtime(g['end_time'])),w=w,elo=me['rating'],opp=op['rating'],sans=s))
        time.sleep(.2)
    return out
if __name__=='__main__':
    A=argparse.ArgumentParser(); A.add_argument('--user',default='matt_chess00'); A.add_argument('--games'); A.add_argument('--out',required=True); A.add_argument('--max-moves',type=int,default=120000); a=A.parse_args(); O=Path(a.out); O.mkdir(parents=True,exist_ok=True)
    G=sorted(json.loads(Path(a.games).read_text()) if a.games else chesscom(a.user),key=lambda g:g['date'])
    # les plus récentes : je ne joue plus comme il y a trois ans
    n=0; k=len(G)
    while k and n<a.max_moves: k-=1; n+=len(G[k]['sans'])//2
    G=G[k:]; X,M,L=[],[],[]
    for gi,g in enumerate(G):
        b=chess.Board(); h=[tok(b)]
        for ply,s in enumerate(g['sans']):
            m=b.parse_san(s); bl=not b.turn
            if (b.turn==chess.WHITE)==g['w'] and b.legal_moves.count()>1:
                X.append(np.packbits(hist8(h).reshape(-1))); M.append((gi,ply,idx(m,bl),g['elo'],g['opp'])); l=np.zeros(4352,bool); l[[idx(q,bl) for q in b.legal_moves]]=1; L.append(np.packbits(l))
            b.push(m); h.append(tok(b))
    np.savez_compressed(O/'coups.npz',X=np.array(X),M=np.array(M,np.int64),L=np.array(L)); (O/'parties.json').write_text(json.dumps(G)); print(len(G),'parties,',len(M),'de mes coups, du',G[0]['date'],'au',G[-1]['date'])
