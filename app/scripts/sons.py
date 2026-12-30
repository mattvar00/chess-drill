"""Fabrique src/assets/pieces.wav, tous les sons de l'app bout à bout.
Usage : python3 scripts/sons.py <dossier des enregistrements> [sortie.wav]   (ffmpeg, numpy, scipy)

Un son = trois couches : un « tic » de contact (2 ms), un corps en bois (deux résonances, éteint en 20 ms), une traîne presque inaudible.
Le corps vient de vraies pièces d'échecs, la glissade du roque d'une carte qu'on fait glisser ; tout est ensuite ramené au même équilibre.

Enregistrements, tous en CC0 1.0 :
- chesson/, plyhouse/ : « Chess Pieces Move (Close) » et « (Far) » par JJTaynos, https://freesound.org/s/733927/ et /s/733932/
- matty/ : « Chess Pieces » par MattyCauldron, Freesound
- card-slide-*.mp3 : Casino Audio, par Kenney
"""
import sys,json,wave,glob,subprocess
import numpy as np
from scipy.signal import butter,sosfiltfilt,resample_poly
SRCDIR=sys.argv[1]; OUT=sys.argv[2] if len(sys.argv)>2 else 'src/assets/pieces.wav'
SR=44100
def dec(f): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,'f4').copy()
def cut(d,ms=300,th=.08):
  a=np.abs(d);on=max(0,int(np.argmax(a>a.max()*th))-60);x=d[on:on+int(ms*SR/1000)];return np.pad(x,(0,max(0,int(ms*SR/1000)-len(x))))
BANDS=[100,160,250,400,630,1000,1600,2500,4000,6300,10000,16000]
def spec(x):
  s=np.abs(np.fft.rfft(x))**2;q=np.fft.rfftfreq(len(x),1/SR);return np.array([10*np.log10(s[(q>=a)&(q<b)].sum()+1e-12) for a,b in zip(BANDS,BANDS[1:])])
def env(x):
  e=np.array([np.sqrt((x[i:i+220]**2).mean()) for i in range(0,len(x)-220,220)]);k=e.argmax();r=20*np.log10(e/e.max()+1e-9);t=lambda v:next((i for i in range(k,len(r)) if r[i]<v),len(r))*5
  return k*5,t(-10),t(-20),t(-30)
rng=np.random.default_rng(7);ms=lambda t:int(t*SR/1000)
def bp(x,a,b,o=2):return sosfiltfilt(butter(o,[a,b],'band',fs=SR,output='sos'),x)
def lp(x,f,o=2):return sosfiltfilt(butter(o,f,'low',fs=SR,output='sos'),x)
def dk(n,tau,at=0):t=np.arange(n)/SR*1000;return np.where(t<at,0,np.exp(-np.maximum(0,t-at)/tau))
SRC={k:cut(dec(SRCDIR+'/'+f),300,.07) for k,f in dict(k1='chesson/knock-1.wav',k2='chesson/knock-2.wav',pd='chesson/put-down.wav',ph='chesson/put-down-hard.wav',to='chesson/touch.wav',p1='plyhouse/wood-1.wav',p3='plyhouse/wood-3.wav',p5='plyhouse/wood-5.wav',ma='matty/move.wav',mc='matty/capture.wav').items()}
def onset(x):  # ramène l'attaque à t=0
  k=int(np.argmax(np.abs(x)));k0=max(0,k-ms(1.2));return x[k0:]
def tick(w=.42,bright=3800):  # le contact : une impulsion très courte, arrondie
  n=ms(6);t=np.arange(n)/SR*1000;p=np.exp(-((t-1.1)/w)**2)-.55*np.exp(-((t-1.1-w*1.5)/(w*1.4))**2);return lp(np.pad(p,(0,ms(10))),bright)
def body(src,L,tau=9,lo=330,hi=1900,f=(486,955,1490),modal=.5,p=1.):
  x=onset(SRC[src]);x=np.pad(x,(0,max(0,L-len(x))))[:L];x=bp(x,lo,hi)*dk(L,tau*1.3);x/=np.abs(x).max()+1e-9
  t=np.arange(L)/SR;m=sum(g*np.sin(2*np.pi*fi*p*t+ph)*np.exp(-t*1000/ta) for fi,g,ta,ph in zip(f,(.8,1,.35),(tau*1.25,tau,tau*.6),(.3,0,1.)))
  a=np.minimum(1,np.arange(L)/ms(.6));return (1-modal)*x+modal*m*a/1.6
def tail(L,lv=-44,tau=55,lo=450,hi=2100):
  x=bp(rng.standard_normal(L+400),lo,hi)[200:200+L];x/=np.sqrt((x**2).mean());return x*10**(lv/20)*dk(L,tau)*np.minimum(1,np.arange(L)/ms(6))
def put(L,*parts):
  y=np.zeros(L)
  for x,at,g in parts:
    i=ms(at);n=min(len(x),L-i);y[i:i+n]+=g*x[:n]
  return y
def fin(y,f=12):n=ms(f);y=y.copy();y[-n:]*=np.linspace(1,0,n);y[:8]*=np.linspace(0,1,8);return y
def knock(src='k1',L=150,tk=1.,bd=.42,p=1.,tau=9,hi=1900,w=.42,br=3800,modal=.5,tl=-44):
  n=ms(L);return put(n,(tick(w/p,br),0,tk),(body(src,n,tau,hi=hi,p=p,modal=modal),1.0,bd),(tail(n,tl),2,1))
# L'équilibre voulu, en décibels par bande de fréquence : le bois d'un coup, d'une prise, d'un échec
T={k:np.array(v,float) for k,v in {'move-self': [-22.8, -12.7, -10.9, -2.2, 0, -3.2, -13.5, -32.4, -42.7, -60.2, -60.5], 'capture': [-16.5, -10.6, -13, -6.3, -3.7, 0, -5.7, -9.3, -11.6, -16.5, -37.2], 'move-check': [-28.5, -28.2, -18.1, -11.7, -0.4, 0, -6.9, -5.8, -6.4, -6.5, -19.6]}.items()}
def rel(s):return s-s.max()
C=np.array([np.sqrt(a*b) for a,b in zip(BANDS,BANDS[1:])])
def curve(y,tgt,mx=9,k=.85):
  for _ in range(3):
    s=spec(np.pad(y,(0,max(0,ms(300)-len(y)))));w=10**(rel(tgt)/14);d=rel(tgt)-rel(s);d-=np.average(d,weights=w);d=np.clip(d*k,-mx,mx);q=np.fft.rfftfreq(len(y),1/SR);y=np.fft.irfft(np.fft.rfft(y)*10**(np.interp(np.log(np.maximum(q,20)),np.log(C),d)/20),len(y))
  return y
def loud(x):
  x=np.pad(x,(0,ms(60)));S=np.fft.rfft(x);q=np.fft.rfftfreq(len(x),1/SR);y=np.fft.irfft(S/np.sqrt(1+(300/np.maximum(q,1))**4),len(x));n=ms(30);return max(np.sqrt((y[i:i+n]**2).mean()) for i in range(0,len(y)-n,60))
def at(y,l):return y*l/loud(y)
L0=.0828
G=.62*L0
mv=[]
for src,p,bd,tau in (('k1',1,.6,7.5),('k2',.985,.62,8),('pd',1.02,.58,7),('p1',.97,.6,8),('p3',1.01,.56,7.5),('ma',.99,.6,7.5)):
  mv.append(at(fin(curve(knock(src,tk=.8,w=.32,bd=bd,p=p,tau=tau,tl=-50),T['move-self'])),G))
def hit(src,L,p=1.,**k):return knock(src,L=L,p=p,**k)
cap=[]
for a,b,p,gap in (('k2','ph',1,7),('to','k1',1.03,8.5),('pd','k2',.98,6.5),('k1','mc',1.01,7.5)):
  n=ms(230);y=put(n,(knock(a,L=60,p=1.7*p,tk=.7,bd=.3,w=.3,br=7000,hi=4200,tl=-60),0,.34),(knock(b,L=200,p=1.22*p,tk=.8,bd=.75,w=.24,br=7000,hi=4200,tau=11,tl=-46),gap,1))
  cap.append(at(fin(curve(y,T['capture'])),G*1.12))
def slide(L,v=1):
  import glob
  d=dec(sorted(glob.glob(SRCDIR+'/card-slide-%d.mp3'%v))[0]);x=cut(d,L+20,.1)[:ms(L)];x=bp(x,350,5200);x=x/np.abs(x).max();n=len(x);return x*np.sin(np.linspace(0,np.pi,n))**.6
cas=[]
for v,(a,b) in ((1,('k1','pd')),(3,('k2','p1'))):
  n=ms(330);y=put(n,(slide(78,v),0,.16),(knock(a,tk=.8,w=.32,bd=.6,p=.95,tau=8,tl=-50),88,1),(knock(b,tk=.8,w=.32,bd=.55,p=1.06,tau=7,tl=-52),188,.72));cas.append(at(fin(lp(y,4500)),G))
chk=[]
for a,b in (('k1','k2'),('pd','k1')):
  n=ms(230);y=put(n,(knock(a,L=200,tk=.8,w=.26,bd=.6,p=1.12,br=6500,hi=3600,tl=-46),0,.8),(knock(b,L=120,tk=.9,w=.22,bd=.5,p=1.5,br=7000,hi=4600,tl=-60),4.5,.75),(knock(a,L=120,tk=.7,w=.22,bd=.4,p=1.9,br=7000,hi=4600,tl=-60),9.5,.5))
  chk.append(at(fin(curve(y,T['move-check'],7,.7)),G*1.05))
def note(f,L=330,tau=48,tk=.22):
  n=ms(L);t=np.arange(n)/SR;y=sum(g*np.sin(2*np.pi*f*r*t)*np.exp(-t*1000/ta) for r,g,ta in ((1,1,tau),(2.0,.16,tau*.45),(3.93,.14,tau*.16)));y*=np.minimum(1,np.arange(n)/ms(1.2));return put(n,(y,0,.6),(tick(.32,3800),0,tk),(body('k1',ms(60),7,p=f/955),.6,.3),(tail(n,-50,70,500,1800),2,1))
n=ms(330);pro=at(fin(put(n,(slide(56,2),0,.13),(knock('k2',tk=.8,w=.3,bd=.4,p=1.1),58,.6),(knock('k1',tk=.8,w=.32,bd=.6),66,1),(note(955,240,40,.1),68,.35))),G)
n=ms(520);mat=at(fin(put(n,(knock('ph',L=230,tk=.8,w=.36,bd=.8,p=.8,tau=13,hi=1700,tl=-44),0,1),(knock('k2',tk=.7,bd=.6,p=.9),165,.42),(knock('pd',tk=.7,bd=.6,p=.96),262,.27),(knock('k1',tk=.7,bd=.6,p=1.02),322,.16),(knock('p1',tk=.7,bd=.6,p=1.06),360,.09)),30),G*1.2)
nt=at(fin(note(880),40),G*.8)
n=ms(260);bad=at(fin(lp(put(n,(knock('ph',L=150,tk=.5,w=.6,bd=.9,p=.5,tau=16,hi=900,tl=-60),0,1),(knock('k2',L=150,tk=.5,w=.6,bd=.9,p=.45,tau=16,hi=900,tl=-60),95,.75)),1500)),G*.9)
FAM=[('move',mv),('cap',cap),('castle',cas),('check',chk),('promo',[pro]),('mate',[mat]),('note',[nt]),('bad',[bad])]
if __name__=='__main__':
  slots=[];out=[];p=0
  for k,l in FAM:
    for y in l:slots.append((k,round(p/SR,4),round(len(y)/SR,4)));z=np.concatenate([y,np.zeros(ms(10))]);out.append(z);p+=len(z)
  o=resample_poly(np.concatenate(out),320,441)
  with wave.open(OUT,'wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(32000);w.writeframes((np.clip(o,-1,1)*32767).astype('<i2').tobytes())
  print(json.dumps(slots))   # à recopier dans CUES (src/ui/sound.ts)
