import chess,collections,math,json
from demande import occ
def feats(o):
    b=chess.Board(o['fen']);me=b.turn;m=chess.Move.from_uci(o['bon'][0]);f=m.from_square;t=o['t'];F=[]
    att=b.attackers(not me,f);pion=any(b.piece_type_at(q)==1 for q in att)
    if t in('pion aile dame a/b chasse','pion aile dame a/b avance','pion aile dame a/b rupture'):F.append('P1 pion a/b (tout)')
    if t=='pion aile dame a/b chasse':F.append('P1a pion a/b chasse une piece')
    if 'chasse' in t:F.append('P1b tout pion qui chasse')
    if t=='pion centre c/d/e avance':F.append('P2 centre, gagner place')
    if t.startswith('pion centre') and 'rupture' not in t:F.append('P2b centre sans contact')
    if t=='echange lourd':
        F.append('P3 dames' if b.piece_type_at(f)==5 else 'P3b tours')
    if t=='echange piece mineure':F.append('P3c mineures')
    if t=='fou recul/transfert':
        F.append('P4 fou attaque par pion' if pion else 'P4b fou attaque autre' if att else 'P4c fou libre')
    if t.startswith('fou') and b.piece_type_at(f)==3 and att and not b.is_capture(m):F.append('P4z fou attaque, le bouger (tout)')
    if t=='cavalier recul/transfert':F.append('P5 cav attaque' if att else 'P5b cav libre')
    if t.startswith('cavalier') and 'recul' not in t and 'sortir' not in t:F.append('P7 cavalier en avant/actif')
    if t in('tour colonne ouverte','tour colonne semi-ouverte','tour derriere un pion','tour dans la colonne'):F.append('P6 tour '+('libre' if not att else 'attaquee'))
    return F
if __name__=='__main__':
    T=collections.defaultdict(lambda:{1:[],0:[]});O=occ()
    for o in O:
        for f in feats(o):T[f][int(o['moi'])].append(o)
    for f,d in sorted(T.items()):
        n,N=len(d[1]),len(d[0]);k,K=sum(o['ok'] for o in d[1]),sum(o['ok'] for o in d[0]);q=(k+K)/(n+N);z=(K/max(1,N)-k/max(1,n))/math.sqrt(max(1e-9,q*(1-q)*(1/max(1,n)+1/max(1,N))))
        mi=[o for o in d[1] if not o['ok']]
        print('%-36s moi %3d %3d%% rates %3d/%2d parties, perte moy rate %.1f | adv %3d %3d%% perte %.1f | z %.1f'%(f,n,100*k/max(1,n),len(mi),len({o['g'] for o in mi}),sum(o['perte'] for o in mi)/max(1,len(mi)),N,100*K/max(1,N),sum(o['perte'] for o in d[0] if not o['ok'])/max(1,N-K),z))
