// Construit src/data/trunk.json : les positions que tu rencontres vraiment, une fiche par position.
// Entrées : lichess.json (parcours du cours contre la base Lichess 1800-2000, blitz et rapide : la part des parties qui
// arrive à chaque position et les réponses adverses) et engine.json (Stockfish : ton coup et les coups qui le valent).
import { Chess } from 'chess.js';
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('.', import.meta.url).pathname;
const rep = JSON.parse(readFileSync(here + '../../src/data/repertoire.json', 'utf8'));
const cards = JSON.parse(readFileSync(here + 'lichess.json', 'utf8'));
const eng = JSON.parse(readFileSync(here + 'engine.json', 'utf8'));
const key = fen => fen.split(' ').slice(0, 4).join(' ');
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
// où chaque position du cours apparaît : ligne, demi-coup, cours
const where = { w: new Map(), b: new Map() };
for (const b of rep.blocs) for (const s of b.systemes) for (const br of s.branches) { const c = new Chess();
  br.moves.forEach((m, k) => { const kk = key(c.fen()) + '|' + m.uci; const M = where[b.side]; if (!M.has(kk)) M.set(kk, []); M.get(kk).push({ sys: s.id, line: br.id, k, note: br.notes?.[k] ?? '', role: br.role ?? '' }); c.move(m.san); }); }
const OK = 30, ALT = 15, MIN = 0.003;
const ideas = JSON.parse(readFileSync(here + 'ideas.json', 'utf8'));
// les phrases réécrites à la main (29 décembre 2026) : ce qu'il veut, puis pourquoi ce coup ; une par position
const mots = JSON.parse(readFileSync(here + 'mots.json', 'utf8'));
// là où le cours a deux coups pour une même position, celui que la fiche retient
const FORCE = { 'r1bqkbnr/pp1ppppp/8/1B6/3pP3/2P5/PP1P1PPP/RNBQK2R b KQkq -': 'a7a6',
  // la Ragozine par la Nimzo : 5.e3, comme en partie (13 fois sur 21), à la place de 5.Qa4+
  'rnbqk2r/ppp2ppp/4pn2/3p4/1bPP4/2N2N2/PP2PPPP/R1BQKB1R w KQkq -': 'e2e3',
  // Smith-Morra (1.e4 c5 2.d4 cxd4 3.c3) : 3…e5, le coup joué en partie, à la place de 3…Nf6
  'rnbqkbnr/pp1ppppp/8/8/3pP3/2P5/PP3PPP/RNBQKBNR b KQkq -': 'e7e5',
  // le cours suit tes coups : là où tu joues toujours un autre coup, aussi bon que celui du cours (parties d'oct. à déc. 2026)
  'rnbqkb1r/ppppp1pp/5n2/5p2/2PP4/8/PP2PPPP/RNBQKBNR w KQkq -': 'b1c3',     // Hollandaise : 3.Nc3 (6 parties sur 6), pas 3.g3
  'rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq -': 'g1f3',    // Nimzo-Indienne : 4.Nf3 (5 sur 7), pas 4.Qc2
  'r1bqkbnr/ppp2ppp/2n5/4P3/2Pp4/5N2/PP2PPPP/RNBQKB1R w KQkq -': 'a2a3',    // Albin : 5.a3 (4 sur 5), pas 5.g3
  'r1b1kbnr/ppppqppp/2n5/4P3/8/5N2/PPP1PPPP/RNBQKB1R w KQkq -': 'b1c3',     // Englund : 4.Nc3 (4 sur 4), pas 4.Bf4
  'r2qkbnr/ppp1pppp/2n5/8/2pPP1b1/5N2/PP3PPP/RNBQKB1R w KQkq -': 'f1c4' };  // Gambit Dame accepté, 3…Nc6 4.Nf3 Bg4 : 5.Bxc4 (3 sur 3), pas 5.d5
// la ligne qui prête sa progression à une position ne change pas quand on ajoute ou range des lignes : sinon ce qui était appris redevient neuf
const OWNER = JSON.parse(readFileSync(here + 'owner.json', 'utf8'));
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const out = []; const byKey = new Map();
const dropped = [];
// une position rangée sous un coup remplacé reste dans l'arbre si le cours y arrive aussi par un autre ordre de coups (Smith-Morra 3…Nf6 = Alapin)
const under = (pre, side) => dropped.some(d => side === d.side && pre.slice(0, d.pre.length + 1).join(' ') === [...d.pre, d.old].join(' '));
const preSet = new Set(cards.filter(c => c.p >= MIN || c.keep).map(c => c.side + c.pre.join(' '))), hasCard = (side, pre) => preSet.has(side + pre.join(' '));
const otherWay = c => { for (const b of rep.blocs) { if (b.side !== c.side) continue; for (const s of b.systemes) for (const br of s.branches) { const g = new Chess(), path = [];
  for (const m of br.moves) { if (key(g.fen()) === key(c.fen)) { if (!under(path, c.side) && hasCard(c.side, path.slice(0, -2))) return path.slice(); break; } path.push(m.uci); g.move(m.san); } } } return null; };
// … ou si elle descend d'une position ainsi gardée : elle la suit sous son nouveau chemin
const moved = [], follow = c => { const m = moved.find(m => m.side === c.side && c.pre.length > m.from.length && c.pre.slice(0, m.from.length).join(' ') === m.from.join(' ')); return m ? [...m.to, ...c.pre.slice(m.from.length)] : null; };
// `keep` : sous le seuil, mais gardée avec sa part réelle, parce que l'ouverture est traitée à fond (Gambit Dame accepté, 26/12/2026)
cards.forEach((c, i) => { if (c.p < MIN && !c.keep) return; if (under(c.pre, c.side)) { const alt = otherWay(c) ?? follow(c); if (!alt) return; moved.push({ side: c.side, from: c.pre, to: alt }); c = { ...c, pre: alt }; }
  const f = FORCE[key(c.fen)]; if (f && f !== c.uci) { dropped.push({ side: c.side, pre: c.pre, old: c.uci }); const d = new Chess(c.fen); c = { ...c, uci: f, san: d.move({ from: f.slice(0, 2), to: f.slice(2, 4) }).san, reps: [] }; i = -1; }
  const hits = where[c.side].get(key(c.fen) + '|' + c.uci) ?? []; if (!hits.length) throw new Error('position hors du cours : ' + c.pre.join(' '));
  const e = eng[i]; const alts = [], ok = [];
  // le moteur note du point de vue des Blancs : pour les Noirs, un coup vaut moins quand son chiffre monte
  if (e) for (const l of e.lines) { if (l.uci === c.uci) continue; const gap = c.side === 'w' ? e.best - l.cp : l.cp - e.best; if (gap <= OK) ok.push(l.uci); if (gap <= ALT && alts.length < 2) { const d = new Chess(c.fen); alts.push(d.move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] }).san); } }
  const withNote = hits.filter(h => h.note), pick = (withNote.find(h => h.role !== 'erreur') ?? withNote[0] ?? hits[0]);
  const idea = mots[hash(c.side + key(c.fen))] ?? cap(ideas[pick.line + ':' + pick.k] ?? pick.note.replace(/^\d*[.…]*\s*\S+(\s*[!?]+)?\s*:\s*/, ''));
  const kept = hits.find(h => h.line === OWNER[hash(c.side + key(c.fen))]) ?? pick;
  const card = { id: hash(c.side + key(c.fen)), side: c.side, fen: c.fen, pre: c.pre, uci: c.uci, san: c.san, p: +c.p.toFixed(5), idea, alts, ok, reps: c.reps.filter(r => r.p >= 8), line: kept.line, k: kept.k, sysSet: [...new Set(hits.map(h => h.sys))], lag: e ? e.best - e.mine : 0, ...(c.keep && c.p < 0.005 ? { ext: 1 } : {}) };
  out.push(card); byKey.set(c.side + c.pre.join(' '), card); });
// l'ouverture d'une position : celle du cours quand il n'y en a qu'une ; sinon celle de la suite la plus fréquente
const kids = c => out.filter(x => x.side === c.side && x.pre.length === c.pre.length + 2 && x.pre.slice(0, c.pre.length).join(' ') === c.pre.join(' ') && x.pre[c.pre.length] === c.uci);
const sysOf = c => { if (c.sys) return c.sys; if (c.sysSet.length === 1) return (c.sys = c.sysSet[0]); const k = kids(c).sort((a, b) => b.p - a.p)[0]; c.sys = (k && c.sysSet.includes(sysOf(k)) ? sysOf(k) : null) ?? c.sysSet[0]; return c.sys; };
out.sort((a, b) => b.pre.length - a.pre.length).forEach(sysOf); out.sort((a, b) => b.p - a.p);
const weak = out.filter(c => c.lag > 60).map(c => `${c.pre.length / 2 | 0}. ${c.san} (${c.lag}) ${c.line}`);
// ---------- l'arbre : chaque fiche connaît sa mère et le coup adverse qui y mène ----------
const nz = u => ({ e1h1: 'e1g1', e1a1: 'e1c1', e8h8: 'e8g8', e8a8: 'e8c8' }[u] || u);
const play = (g, u) => g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const posOf = pre => { const g = new Chess(); for (const u of pre) play(g, u); return g; };
const byPos = new Map(out.map(c => [c.side + key(c.fen), c]));
// les suites principales prolongées : après la dernière position du tronc, la réponse la plus jouée et ton coup du cours
const ext = JSON.parse(readFileSync(here + 'ext.json', 'utf8')); let made = 0; const extJobs = [];
const eng2 = (() => { try { return JSON.parse(readFileSync(here + 'ext-engine.json', 'utf8')); } catch { return {}; } })();
for (const e of ext) { const path = e.pre.split(','), side = path.length % 2 ? 'w' : 'b';
  let cur = byKey.get(side + path.slice(0, -1).join(' '));
  if (!cur || nz(cur.uci) !== path[path.length - 1]) { if (under(path, side)) continue; throw new Error('feuille introuvable : ' + e.pre); }   // sous un coup remplacé : plus rien à prolonger
  for (const st of e.steps) { const g = posOf(path);
    const reps = st.top.filter(([, p]) => p >= 8).map(([u, p]) => { const d = new Chess(g.fen()); return { uci: u, san: play(d, u).san, p }; });
    if (!cur.reps.length) cur.reps = reps; if (!st.mine) break;
    const reply = st.top[0][0]; play(g, reply); const fen = g.fen(), was = byPos.get(side + key(fen));
    // la position existe déjà : sous le seuil dans cette branche (on la garde), ou dans une autre branche (on la rejoint, voir « joins »)
    if (was) { if (was.pre.map(nz).join(',') !== [...path, reply].join(',') || nz(was.uci) !== st.mine) break; if (was.p < 0.005) was.ext = 1; path.push(reply, st.mine); cur = was; continue; }
    const hits = where[side].get(key(fen) + '|' + st.mine) ?? []; if (!hits.length) break;
    const withNote = hits.filter(h => h.note), pick = (withNote.find(h => h.role !== 'erreur') ?? withNote[0] ?? hits[0]);
    const kept = hits.find(h => h.line === OWNER[hash(side + key(fen))]) ?? pick;
    const pre = [...path, reply], k2 = side + pre.join(',') + ',' + st.mine, e2 = eng2[k2];
    const card = { id: hash(side + key(fen)), side, fen, pre, uci: st.mine, san: play(new Chess(fen), st.mine).san, p: +(cur.p * st.top[0][1] / 100).toFixed(4),
      idea: mots[hash(side + key(fen))] ?? cap(ideas[pick.line + ':' + pick.k] ?? pick.note.replace(/^\d*[.…]*\s*\S+(\s*[!?]+)?\s*:\s*/, '')), ok: e2?.ok ?? [], reps: [], line: kept.line, k: kept.k, sys: cur.sys, ext: 1 };
    out.push(card); byPos.set(side + key(fen), card); byKey.set(side + pre.join(' '), card); made++; extJobs.push({ side, pre, uci: st.mine, fen });
    path.push(reply, st.mine); cur = card; } }
writeFileSync(here + 'ext-jobs.json', JSON.stringify(extJobs));
// la mère (par le chemin), le coup adverse, sa part des parties
for (const c of out) { if (c.pre.length < (c.side === 'w' ? 2 : 1)) continue;
  const last = c.pre[c.pre.length - 1], g = posOf(c.pre.slice(0, -1)), san = play(g, last).san;
  if (c.pre.length < 2) { c.via = { uci: nz(last), san, f: Math.max(1, Math.round(c.p * 100)) }; continue; }
  const par = byKey.get(c.side + c.pre.slice(0, -2).join(' ')); if (!par || par.uci !== c.pre[c.pre.length - 2]) throw new Error('fiche orpheline : ' + c.pre.join(' '));
  c.par = par.id; c.via = { uci: nz(last), san, f: par.reps.find(r => nz(r.uci) === nz(last))?.p ?? Math.max(1, Math.round(100 * c.p / par.p)) }; }
// une fiche gardée hors du seuil (suite principale) garde aussi ses mères
const byId = new Map(out.map(c => [c.id, c])); for (const c of out) if (c.ext) for (let a = byId.get(c.par); a && a.p < 0.005 && !a.ext; a = byId.get(a.par)) a.ext = 1;
const member = c => c.p >= 0.005 || c.ext;
// les transpositions : une réponse adverse qui mène à une position rangée dans une autre branche
let joins = 0; for (const c of out) { if (!member(c)) continue; const g = posOf([...c.pre, c.uci]);
  for (const r of c.reps) { const d = new Chess(g.fen()); play(d, r.uci); const t = byPos.get(c.side + key(d.fen())); if (t && member(t) && t.par !== c.id) { (c.joins ??= []).push({ uci: nz(r.uci), san: r.san, f: r.p, to: t.id }); joins++; } } }
// la qualité des coups adverses (Stockfish) : on ne marque que les écarts entre « le plus joué » et « le meilleur »
const Q = { ...JSON.parse(readFileSync(here + 'replies.json', 'utf8')), ...(eng2.replies ?? {}) }; const WEAK = 50, BEST = 20; let nWeak = 0, nBest = 0;
const kidsOf = new Map(); for (const c of out) if (c.par) { if (!kidsOf.has(c.par)) kidsOf.set(c.par, []); kidsOf.get(c.par).push(c); }
for (const c of out) { const q = Q[c.side + [...c.pre, c.uci].map(nz).join(',')]; if (!q) continue; const kids = kidsOf.get(c.id) ?? []; if (!kids.length) continue;
  const g = posOf([...c.pre, c.uci]), sanOf = u => { try { return play(new Chess(g.fen()), u).san; } catch { return ''; } };
  const top = c.reps[0] ? nz(c.reps[0].uci) : nz(kids.slice().sort((a, b) => b.p - a.p)[0].via.uci), gap = u => (q.reps[u] == null ? null : q.best.cp - q.reps[u]);
  const topWeak = (gap(top) ?? 0) >= WEAK;
  for (const k of kids) { const u = k.via.uci, gp = gap(u); if (gp == null) continue; if (u === top) k.via.top = 1;
    if (gp >= WEAK) { k.via.q = 'weak'; const b = sanOf(q.best.uci); if (b) k.via.alt = b; nWeak++; }
    else if (topWeak && gp <= BEST && u !== top) { k.via.q = 'best'; k.via.alt = sanOf(top); nBest++; } } }
for (const c of out) if (c.via?.q) console.log('  écart :', c.pre.length, c.sys, c.via.san, c.via.f + ' %', c.via.q, c.via.top ? 'le plus joué' : '', '→', c.via.alt);
console.log('prolongements :', made, '; transpositions :', joins, '; coups adverses moins bons :', nWeak, '; meilleurs mais moins joués :', nBest, '; dans l\'arbre :', out.filter(member).length, 'dont', out.filter(c => c.p >= 0.005).length, 'au seuil');
// les coups « aussi bons » ne s'affichent pas encore : le moteur seul propose des coups que personne ne joue ; `ok` sert à ne pas compter faux un coup qui se vaut
// revérifié au moteur le 24/12/2026 : ces réponses « aussi bonnes » perdent en fait 0,6 pion ou plus
const NO = new Set(JSON.parse(readFileSync(here + 'ok-exclus.json', 'utf8'))); for (const c of out) c.ok = c.ok.filter(u => !NO.has(key(c.fen) + '|' + u));
for (const c of out) { delete c.sysSet; delete c.lag; delete c.alts; c.last = c.pre[c.pre.length - 1] ?? ''; c.ply = c.pre.length; delete c.pre; }
// ---------- toutes les lignes du cours, vues comme des suites de positions (identifiants) ----------
// Sert à compter « lignes apprises » sans rejouer le cours dans le navigateur. `d` : rang de la première position hors de l'arbre.
// Une position garde le coup de la première ligne qui la crée ; une ligne qui y joue autre chose s'arrête à ce qui est commun.
const treeUci = new Map(out.filter(c => c.p >= 0.005 || c.ext).map(c => [c.id, c.uci])), deepUci = new Map(), courseIdx = [];
for (const b of rep.blocs) for (const sy of b.systemes) for (const br of sy.branches) { const g = new Chess(), ids = []; let d = -1, cut = 0;
  for (let k = 0; k < br.moves.length; k++) { const m = br.moves[k];
    if ((k % 2 === 0) === (b.side === 'w')) { const id = hash(b.side + key(g.fen())); let u = treeUci.get(id) ?? deepUci.get(id); if (!u) { u = FORCE[key(g.fen())] ?? m.uci; deepUci.set(id, u); }
      if (u !== m.uci) { cut = 1; break; } if (!treeUci.has(id) && d < 0) d = ids.length; ids.push(id); }
    g.move(m.san); }
  // `x` : la ligne joue un autre coup que le cours à une position déjà prise ; elle ne se joue pas en entier, l'app ne la liste pas
  if (ids.length) courseIdx.push({ s: sy.id, id: br.id, ids, d: d < 0 ? ids.length : d, ...(cut ? { x: 1 } : {}) }); }
console.log('lignes du cours indexées :', courseIdx.length, '; positions plus loin :', deepUci.size);
writeFileSync(here + '../../src/data/trunk.json', JSON.stringify({ v: 3, source: 'Lichess, blitz et rapide, 1800-2000', cards: out, lines: courseIdx, mots: Object.fromEntries(Object.entries(mots).filter(([id]) => !out.some(c => c.id === id))) }));
console.log(out.length, 'fiches ;', out.filter(c => c.p >= 0.005).length, 'à 0,5 % ;', out.filter(c => c.p >= 0.01).length, 'à 1 % ; sans idée :', out.filter(c => !c.idea).length, '; avec coups tolérés :', out.filter(c => c.ok.length).length);
if (weak.length) console.log('coups du cours nettement sous le meilleur :\n ' + weak.join('\n '));
const per = {}; for (const c of out) if (c.p >= 0.005) per[c.sys] = (per[c.sys] || 0) + 1; console.log(JSON.stringify(per));
