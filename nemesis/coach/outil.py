"""L'outil de l'agent. python3 outil.py "FEN" [coups en anglais séparés par des espaces] [--n 3] : joue les coups, puis dit la position et les meilleures suites."""
import sys,chess,chess.engine
from fiche import san,fait,mat,fr
a=sys.argv[1:];n=3
if '--n' in a: i=a.index('--n');n=int(a[i+1]);a=a[:i]+a[i+2:]
b=chess.Board(a[0]);me=b.turn
for s in ' '.join(a[1:]).split():
    m=b.parse_san(s);print(f"{'' if b.turn else '…'}{b.san(m)}",'('+('toi' if b.turn==me else 'lui')+') :',', '.join(fait(b,m,me)) or 'coup calme');b.push(m)
print('au trait :','toi' if b.turn==me else 'lui','| matériel (toi - lui) :',mat(b,me),'| FEN',b.fen())
if b.is_game_over(): print('fini',b.result());sys.exit()
with chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish') as e:
    for i in e.analyse(b,chess.engine.Limit(depth=17),multipv=n):
        c=b.copy();[c.push(m) for m in i['pv'][:8]];print(i['score'].pov(me),b.variation_san(i['pv'][:8]),'| matériel au bout',mat(c,me))
