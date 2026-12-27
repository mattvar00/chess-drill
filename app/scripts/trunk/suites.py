"""Le plan joué jusqu'au bout : à la fin d'une ligne qui s'arrête en plein échange, avant que du matériel tombe, ou dont le plan dépend de sa réponse,
une ou deux suites, jusqu'à ce que la position soit calme. Ses coups sont les plus probables à 1900 (Maia 3), les miens ceux de Stockfish, ou de la théorie quand elle les vaut. Les réponses que le plan nomme (« s'il prend c6 », « s'il joue Qe2 ») passent d'abord.
Usage : python3 scripts/trunk/suites.py <part> <parts> [ids] ; écrit scripts/trunk/suites-<part>.json (repris où il en était), à fusionner dans src/data/suites.json."""
import json, sys, os, re, math, subprocess, chess, chess.engine, chess.polyglot
A = os.path.dirname(os.path.abspath(__file__)); D = A + '/../../src/data/'; part, parts = int(sys.argv[1]), int(sys.argv[2]); only = set(sys.argv[3].split(',')) if len(sys.argv) > 3 else None
R = json.load(open(D + 'repertoire.json')); V = {l['id'] for l in json.load(open(D + 'trunk.json'))['lines'] if not l.get('x')}; OUT = f'{A}/suites-{part}.json'; O = json.load(open(OUT)) if os.path.exists(OUT) else {}
VAL = {1: 1, 2: 3, 3: 3, 4: 5, 5: 9}; mat = lambda b, me: sum(VAL.get(p.piece_type, 0) * (1 if p.color == me else -1) for p in b.piece_map().values())
e = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); e.configure({'Threads': 1, 'Hash': 192}); N = 200000
def look(b, me, k=1, **o): return [(r['score'].pov(me).score(mate_score=3000), r['pv']) for r in e.analyse(b, chess.engine.Limit(nodes=N * (2 if k > 1 else 1)), multipv=k, **o) if r.get('pv')]
FINS = json.load(open(A + '/fins/fins.json')) if os.path.exists(A + '/fins/fins.json') else {}   # moteur.py : les réponses à la fin de chaque ligne
def ends(b, me, x):
    f = FINS.get(x['id'])
    if not f or f['fen'] != b.fen(): return look(b, me, 3)
    T = []
    for s, p in f['pv']:
        g = b.copy(); pv = []
        for w in p.split():
            if not re.match(r'^\d+\.+$', w): pv.append(g.push_san(w))
        T.append((s, pv))
    return T
W = lambda c: 100 / (1 + math.exp(-0.00368208 * max(-1500, min(1500, c))))
MAIA = subprocess.Popen(['npx', 'tsx', A + '/maia-serveur.ts', '1900'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, cwd=A + '/../..')
while (l := MAIA.stdout.readline()).strip() != 'prêt':
    if not l: raise SystemExit('Maia ne démarre pas')
def human(b):   # ce qu'un adversaire à 1900 joue ici : [(coup, probabilité)]
    r = b.root(); MAIA.stdin.write(json.dumps({'fen': b.fen(), 'prior': [m.uci() for m in b.move_stack]}) + '\n'); MAIA.stdin.flush(); return [(chess.Move.from_uci(u), p) for u, p in json.loads(MAIA.stdout.readline())]
# la théorie : livres de parties de grands maîtres (paquet npm ceruleanjs_opening_books, hors du dépôt)
BOOKS = [chess.polyglot.open_reader(os.environ['LIVRES'] + '/' + f) for f in ('gm2001.bin', 'rodent.bin')] if os.environ.get('LIVRES') else []
def theory(b): return {x.move for r in BOOKS for x in r.find_all(b)}
def named(b, plan):
    L = []
    for t in re.findall(r"(?:S'il joue|Si|S'il recule en|S'il va en|Contre|Sur) ([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8]\+?|O-O)", plan):
        try: L.append(b.parse_san(t))
        except Exception: pass
    for t in re.findall(r"(?:S'il prend|s'il prend)(?: en)? ([a-h][1-8])", plan): L += [m for m in b.legal_moves if b.is_capture(m) and chess.square_name(m.to_square) == t]
    return L
def roll(b, me, rep, plan):
    """La suite après sa réponse : mes meilleurs coups (celui du plan s'il se vaut), les siens, jusqu'au calme."""
    g = b.copy(); g.push(rep); mv = [rep]; ev = []; m0 = mat(b, me); left = list(plan)
    for i in range(6):
        L = look(g, me, 3); ev.append(L[0][0]); best, pv = L[0]; th = theory(g); mine = next((p[0] for s, p in L if p[0].uci() in left and best - s <= 25), None) or next((p[0] for s, p in L if p[0] in th and best - s <= 20), pv[0]); left = [u for u in left if u != mine.uci()]
        took = g.is_capture(mine); g.push(mine); mv.append(mine)
        if g.is_game_over(): ev.append(3000 if g.is_checkmate() else 0); break
        s, pv = look(g, me)[0]; ev.append(s); r = human(g)[0][0]; noisy = any(g.is_capture(q) or g.gives_check(q) for q in (r, pv[0])) or g.is_check()
        # calme : il n'a rien à prendre, et ce que Stockfish promet se compte déjà en pièces (ou on a assez vu)
        after = g.copy(); [after.push(x) for x in pv[:5]]; more = mat(after, me) - mat(g, me)
        if i >= (2 if s >= 50 else 1) and not noisy and more <= 0 and (s < 130 or mat(g, me) > m0 or i >= 4): break
        if i == 5: break
        g.push(r); mv.append(r)
    b2 = b.copy(); san = []
    for m in mv: san.append(b2.san(m)); b2.push(m)
    return [' '.join(san), [max(-3000, min(3000, x)) for x in ev]]
J = []
for bl in R['blocs']:
    for s in bl['systemes']:
        for x in s['branches']:
            if x['id'] in V and x.get('fin') and x['id'] not in O and (only is None or x['id'] in only): J.append((bl['side'] == 'w', x))
for n, (me, x) in enumerate(J[part::parts]):
    b = chess.Board(); [b.push_uci(m['uci']) for m in x['moves']]
    if b.turn == me: b.pop()
    if b.is_game_over(): O[x['id']] = []; continue
    f = x['fin']; T = ends(b, me, x); m0 = mat(b, me); hot = gain = 0
    for s, p in T[:2]:
        h = b.copy(); q = 0
        for i, m in enumerate(p[:10]): q += i < 6 and (h.is_capture(m) or h.gives_check(m)); h.push(m)
        hot = max(hot, q); gain = max(gain, mat(h, me) - m0)
    N1 = named(b, f['plan']); cand = []
    if hot >= 3 or (gain >= 1 and T[0][0] >= 50) or (N1 and T[0][0] >= 40) or T[0][0] >= 150:
        top = T[0][0]; P = [p[0] for _, p in T]; good = []
        for m in dict.fromkeys(N1): s = look(b, me, 1, root_moves=[m])[0][0]; good.append((s, m))
        good.sort(key=lambda t: t[0]); cand = [m for s, m in good if s - top <= 180][:2]
        H = human(b); prob = dict(H)
        # puis ce qu'un humain joue le plus ; à défaut, le meilleur coup
        for m, p in H:
            if len(cand) < 2 and m not in cand and p >= .18: cand.append(m)
        if not cand: cand = [T[0][1][0]]
        cand.sort(key=lambda m: -prob.get(m, 0))
    keep = []
    for m in cand[:2]:
        s = roll(b, me, m, f['coups']); g = b.copy(); [g.push_san(w) for w in s[0].split()]
        if not g.is_game_over(): s[1][-1] = max(-3000, min(3000, e.analyse(g, chess.engine.Limit(nodes=900000))['score'].pov(me).score(mate_score=3000)))
        if W(s[1][-1]) >= W(T[0][0]) - 5: keep.append(s)   # une suite qui perd l'avantage en route ne se montre pas
    O[x['id']] = keep
    if n % 10 == 0: json.dump(O, open(OUT, 'w'), ensure_ascii=False); print(n, len(J[part::parts]), flush=True)
json.dump(O, open(OUT, 'w'), ensure_ascii=False); e.quit(); MAIA.stdin.close(); print('fini', len(O))
