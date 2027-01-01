"""Essai 'geste offert' sur mes occasions manquees (une seule sorte de coup gardait la valeur)."""
import json,sys
from multiprocessing import Pool
import offert
from demande import occ
TY=('pion aile','pion centre','pion f','tour','recul','actif','en avant','avant-poste','echange lourd','echange piece')
if __name__=='__main__':
    X=[]
    for o in occ():
        if o['moi'] and not o['ok'] and o['perte']<=15 and any(t in o['t'] for t in TY):
            u=o['bon'][0];X.append(dict(g=o['g'],moi=True,t=o['t'],bon=o['bon'],j=o['j'],perte=o['perte'],pertes=[o['perte']],trou=o['best']-next((w for v,w in o['T'] if v not in o['bon']),0),tours=[(o['i'],u,o['best'],o['best'],o['u'],o['best'],o['best']-o['perte'])]))
    print(len(X),flush=True);O=[]
    with Pool(4,offert.init) as p:
        for k,e in enumerate(p.imap_unordered(offert.job,X)):
            O.append(e)
            if k%20==0:json.dump(O,open('test2.json','w'));print(k,flush=True)
    json.dump(O,open('test2.json','w'));print('fini')
