import json,sys,chess,collections
from plan import P,typ
from demande import occ
from regles import feats
def juge(e,o):
    b=chess.Board(e['fen0']);l=e['planz']-e['fin'];e['l']=l;u=chess.Move.from_uci(e['tours'][-1][1])
    if l<3:return 'perte<3 au recalcul'
    if b.is_capture(u):return 'capture (autre essai)'
    if e['offre'] is None:return 'non testable'
    if e['offre']<.5*l:return 'ne rend pas'
    if e['rang']>1+.25*e['n_autres']:return 'pas mieux que les autres'
    return 'ok'
def charge():
    O={(o['g'],o['i']):o for o in occ() if o['moi']};R=[]
    for e in json.load(open('test2.json')):
        o=O[e['g'],e['tours'][0][0]];e['o']=o;e['f']=feats(o);e['v']=juge(e,o);R.append(e)
    return R
if __name__=='__main__':
    R=charge();D=collections.defaultdict(list)
    for e in R:
        for f in e['f']:D[f].append(e)
    for f,X in sorted(D.items()):
        ok=[e for e in X if e['v']=='ok'];print(f,len(X),dict(collections.Counter(e['v'] for e in X)),'| parties ok',len({e['g'] for e in ok}),'perte tot %.0f'%sum(e['l'] for e in ok))
