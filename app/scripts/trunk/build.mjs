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
// là où le cours a deux coups pour une même position, celui que la fiche retient
const FORCE = { 'r1bqkbnr/pp1ppppp/8/1B6/3pP3/2P5/PP1P1PPP/RNBQK2R b KQkq -': 'a7a6' };
const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
const out = []; const byKey = new Map();
const dropped = [];
cards.forEach((c, i) => { if (c.p < MIN) return; if (dropped.some(d => c.side === d.side && c.pre.slice(0, d.pre.length + 1).join(' ') === [...d.pre, d.old].join(' '))) return;
  const f = FORCE[key(c.fen)]; if (f && f !== c.uci) { dropped.push({ side: c.side, pre: c.pre, old: c.uci }); const d = new Chess(c.fen); c = { ...c, uci: f, san: d.move({ from: f.slice(0, 2), to: f.slice(2, 4) }).san, reps: [] }; i = -1; }
  const hits = where[c.side].get(key(c.fen) + '|' + c.uci) ?? []; if (!hits.length) throw new Error('position hors du cours : ' + c.pre.join(' '));
  const e = eng[i]; const alts = [], ok = [];
  if (e) for (const l of e.lines) { if (l.uci === c.uci) continue; const gap = Math.max(e.mine - l.cp, e.best - l.cp); if (gap <= OK) ok.push(l.uci); if (gap <= ALT && alts.length < 2) { const d = new Chess(c.fen); alts.push(d.move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] }).san); } }
  const withNote = hits.filter(h => h.note), pick = (withNote.find(h => h.role !== 'erreur') ?? withNote[0] ?? hits[0]);
  const idea = cap(ideas[pick.line + ':' + pick.k] ?? pick.note.replace(/^\d*[.…]*\s*\S+(\s*[!?]+)?\s*:\s*/, ''));
  const card = { id: hash(c.side + key(c.fen)), side: c.side, fen: c.fen, pre: c.pre, uci: c.uci, san: c.san, p: +c.p.toFixed(4), idea, alts, ok, reps: c.reps, line: pick.line, k: pick.k, sysSet: [...new Set(hits.map(h => h.sys))], lag: e ? e.best - e.mine : 0 };
  out.push(card); byKey.set(c.side + c.pre.join(' '), card); });
// l'ouverture d'une position : celle du cours quand il n'y en a qu'une ; sinon celle de la suite la plus fréquente
const kids = c => out.filter(x => x.side === c.side && x.pre.length === c.pre.length + 2 && x.pre.slice(0, c.pre.length).join(' ') === c.pre.join(' ') && x.pre[c.pre.length] === c.uci);
const sysOf = c => { if (c.sys) return c.sys; if (c.sysSet.length === 1) return (c.sys = c.sysSet[0]); const k = kids(c).sort((a, b) => b.p - a.p)[0]; c.sys = (k && c.sysSet.includes(sysOf(k)) ? sysOf(k) : null) ?? c.sysSet[0]; return c.sys; };
out.sort((a, b) => b.pre.length - a.pre.length).forEach(sysOf); out.sort((a, b) => b.p - a.p);
const weak = out.filter(c => c.lag > 60).map(c => `${c.pre.length / 2 | 0}. ${c.san} (${c.lag}) ${c.line}`);
// les coups « aussi bons » ne s'affichent pas encore : le moteur seul propose des coups que personne ne joue ; `ok` sert à ne pas compter faux un coup qui se vaut
for (const c of out) { delete c.sysSet; delete c.lag; delete c.alts; c.last = c.pre[c.pre.length - 1] ?? ''; c.ply = c.pre.length; delete c.pre; }
writeFileSync(here + '../../src/data/trunk.json', JSON.stringify({ v: 1, source: 'Lichess, blitz et rapide, 1800-2000', cards: out }));
console.log(out.length, 'fiches ;', out.filter(c => c.p >= 0.005).length, 'à 0,5 % ;', out.filter(c => c.p >= 0.01).length, 'à 1 % ; sans idée :', out.filter(c => !c.idea).length, '; avec coups tolérés :', out.filter(c => c.ok.length).length);
if (weak.length) console.log('coups du cours nettement sous le meilleur :\n ' + weak.join('\n '));
const per = {}; for (const c of out) if (c.p >= 0.005) per[c.sys] = (per[c.sys] || 0) + 1; console.log(JSON.stringify(per));
