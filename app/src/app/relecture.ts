/**
 * La partie contre mon Némésis, relue comme une leçon de Progrès : l'histoire en une phrase, puis chaque coup qui a compté (ce qui coince, le
 * conseil, la règle). Sous l'échiquier, tous les coups : deux flèches pour avancer et reculer, ou toucher un coup. Chaque coup se raconte.
 */
import { Chess, tryMove, uciToObj, type Move } from '../core/chess';
import { advice, at, does, habit, said, isReflex, rule, passed, sanLine, story, telling, trapId, troubles, type Moment } from '../core/relecture';
import { dite, dites, ideeDe, type Idee } from '../core/idee';
import type { Color } from '../core/types';
import { peak, type Slide } from '../core/usure';
import notes from '../data/pieges.json';
import { told } from '../core/coach';
import { Board } from '../ui/board';
import { nemesis, type Foe } from '../ui/coach';
import { $, esc, icon } from '../ui/dom';
import { move, rich, titre } from '../ui/notation';
import { calm, swapIn } from '../ui/motion';
import { explorerSlot } from './explorer';
import { playFrom, replayMoment, type Replayed } from './rejoue';
import { evalBar, setChances } from '../ui/evalbar';

/** Les explications écrites à la main pour les pièges connus : ce qui coince, le conseil, la règle. */
const NOTES = notes as unknown as Record<string, { k: string; o: string; /** Mon coup. */ m: string; /** Le bon coup dont parle le conseil : si le cours en préfère un autre, c'est sa raison qui compte. */ b: string; r: string }>;
/** L'explication d'un coup : celle écrite pour ce piège, sinon celle des règles. */
/** Cette erreur a déjà son texte, écrit et relu d'avance. */
export const written = (side: Color, m: Moment) => NOTES[trapId(side, m.fen)]?.m === m.uci || !!told(m.fen, m.uci);
export function explained(side: Color, m: Moment): { ko: string[]; ok: string[]; rule: string } {
  const N = NOTES[trapId(side, m.fen)], own = N && m.kind !== 'found' && m.uci === N.m, same = own && m.good?.uci === N.b;
  const C = own || m.kind === 'found' ? null : told(m.fen, m.uci);
  return { ko: own ? [N.k] : C ? [C.mal] : m.proof?.ko ?? troubles(m), ok: same && N.o ? [N.o] : C && m.good?.uci === C.b ? [C.bon] : m.proof?.ok.length ? m.proof.ok : advice(m), rule: own && (same || !m.good || !N.r.includes(m.good.san)) ? N.r : rule(m, m.proof?.ko ?? troubles(m)) };
}
/** `W` : mes chances après chaque demi-coup ; `aim` : ce que le Némésis espérait de moi après son coup. */
export interface Replay { side: Color; sans: string[]; W: number[]; moments: Moment[]; /** Ce qui a fondu sans faute, et ce qu'il préparait. */ wore?: { s: Slide; plan: string }; ideas: Map<number, string>; aim: Map<number, { san: string; p: number }>; face: Foe; jab: string; next: string; /** Ce que sera la partie suivante. */ then: string; /** Ce que la partie a donné d'autre, en phrases courtes. */ facts: string[]; onNext: () => void; /** Retour à la page du Némésis. */ onEnd: () => void; head: (sub: string) => void; level: number; known: (fen: string, uci: string) => boolean }
type View = { k: 'une' } | { k: 'us' } | { k: 'ko' | 'ok' | 'jeu' | 'lu'; m: Moment };
const signOf = (loss: number): [string, string, string] => (loss >= 20 ? ['??', 'blunder', 'Gaffe'] : loss >= 10 ? ['?', 'mistake', 'Erreur'] : ['?!', 'inacc', 'Imprécision']);

export function mountRelecture(host: HTMLElement, R: Replay): () => void {
  const S: View[] = [{ k: 'une' }, ...(R.wore ? [{ k: 'us' as const }, ...(R.wore.s.pivot ? [{ k: 'jeu' as const, m: R.wore.s.pivot }] : [])] : []), ...R.moments.flatMap((m): View[] => (m.kind === 'found' ? [{ k: 'ok', m }, ...(m.lure ? [{ k: 'lu' as const, m }] : [])] : [{ k: 'ko', m }, ...(m.good && m.good.uci !== m.uci ? [{ k: 'ok' as const, m }, ...(m.kind === 'miss' ? [{ k: 'jeu' as const, m }] : [])] : [])]))], St = story(R.moments, R.W[R.W.length - 1], R.W[peak(R.W, R.side)]);
  host.innerHTML = `<div class="trainer lec rel"><div class="tboard">${evalBar(R.side)}<div id="rBoard"></div><div class="rl-s"><button type="button" id="rB" aria-label="Coup précédent">${icon('chev')}</button><div class="mstrip" id="rS" role="group" aria-label="Les coups"></div><button type="button" id="rF" aria-label="Coup suivant">${icon('chev')}</button></div></div>
    <div class="tside"><div class="lmain" id="rM"><div class="lx" id="rX" aria-live="polite"></div><nav class="lnav"><button type="button" class="btn" id="lp" aria-label="Étape précédente">${icon('back')}</button><div class="lpg" id="rP" role="img"></div><button type="button" class="btn pri" id="rN"></button></nav></div><div id="rE" hidden></div></div></div>`;
  const strip = $('#rS', host), X = $('#rX', host), next = $<HTMLButtonElement>('#rN', host), prev = $<HTMLButtonElement>('#lp', host), nav = $('.lnav', host);
  let vue = 0, n = 0, line = R.sans, cut = 0, target = R.sans.length, ply = target, last: Move | null = null, timer = 0, arrow: { from: string; to: string; cls: string } | null = null, sign: { at: number; s: [string, string, string] } | null = null, html = '', dead = false, play: Replayed | null = null, after: number | null = null, /** Son coup à lui, dessiné comme pendant la partie : à quel demi-coup, et quoi. */ sienne: { at: number; i: Idee } | null = null;
  const firsts = new Map(R.moments.filter(m => m.kind !== 'found').map(m => [m.i + 1, m]));
  const board = new Board($('#rBoard', host), { movable: () => (XS.active() ? XS.active()!.movable() : play?.movable() ?? null), onMove: m => (XS.active() ? XS.active()!.onMove(m) : play?.onMove(m)) });
  const XS = explorerSlot(board, () => $('#rM', host), () => $('#rE', host), () => { stop(); $('.rl-s', host).hidden = true; return { fen: new Chess().fen(), orient: R.side, lines: [{ label: 'La partie', sans: line }], start: ply }; }, () => { $('.rl-s', host).hidden = false; show(ply); });
  const stop = () => { vue++; clearTimeout(timer); timer = 0; play?.stop(); play = null; };
  /** Ce que dit un coup qu'on parcourt : ce qu'il fait, ce qu'il espérait de moi, ou ce que j'avais d'abord joué. */
  function told(k: number): string {
    const here = `<button type="button" class="btn rl-j" data-from="${k}">Jouer d'ici</button>`; if (!k) return `<p class="lo">Le début de la partie.</p>${here}`; const c = new Chess(); for (const s of line.slice(0, k - 1)) tryMove(c, s); const fen = c.fen(), m = tryMove(c, line[k - 1]); if (!m) return ''; const me = m.color === R.side, inGame = line === R.sans || k <= cut, a = inGame ? R.aim.get(k) : undefined, f = inGame ? firsts.get(k) : undefined, t = (inGame && me ? R.ideas.get(k) : '') || telling(fen, m, me);
    return `<h2>${rich(at(k - 1, m.san))}</h2>${t ? `<p>${rich(t)}</p>` : ''}${a ? `<p class="rl-a">Mon idée : que tu joues ${rich(at(k, a.san))}, comme ${Math.max(1, Math.round(a.p * 10))} fois sur 10.</p>` : ''}${f ? `<p class="lo">Tu avais d'abord joué ${rich(at(k - 1, f.san))}.</p>` : ''}${c.isGameOver() ? '' : here}`;
  }
  function show(k: number, slide = false, sien = true): void {
    const c = new Chess(); last = null; for (const s of line.slice(0, k)) last = tryMove(c, s); ply = k; board.set(c, R.side, last, slide, !slide);
    const s = sign && k === sign.at && last ? { sq: last.to, text: sign.s[0], cls: sign.s[1], label: sign.s[2] } : null; board.overlay({ badge: s, arrows: arrow && k === target ? [arrow] : [] }); if (sienne && sien && k === sienne.at) { const I = sienne.i, v = ++vue; setTimeout(() => { if (!dead && vue === v) void board.idee(I); }, slide ? 220 : 0); } else vue++;
    // la barre : mes chances ici ; dans une suite montrée, celles que donne le coup dont on parle
    setChances(host, line === R.sans || k <= cut ? R.W[k] ?? null : after, R.side);
    strip.querySelectorAll<HTMLElement>('.mc').forEach((b, i) => { b.classList.toggle('cur', i + 1 === k); if (i + 1 === k) strip.scrollTo({ left: b.offsetLeft - strip.clientWidth / 2 + b.offsetWidth / 2, behavior: slide && !calm() ? 'smooth' : 'auto' }); }); if (!k) strip.scrollTo({ left: 0 });
    $<HTMLButtonElement>('#rB', host).disabled = !k; $<HTMLButtonElement>('#rF', host).disabled = k >= line.length;
  }
  /** On quitte l'explication pour se promener : le texte suit le coup, et le bouton ramène. */
  function walk(k: number): void { stop(); if (k < 0 || k > line.length) return; const back = k === target || (k > cut && S[n].k !== 'une'); show(k, Math.abs(k - ply) === 1, back); X.className = `lx k-${back ? S[n].k : 'coup'}`; X.innerHTML = back ? html : told(k); X.scrollTop = 0; if (back) label(); else { nav.classList.remove('two'); next.classList.remove('cgo'); prev.className = 'btn'; next.textContent = S[n].k === 'une' ? 'Revenir au bilan' : 'Revenir à l\'idée'; next.onclick = () => go(n); prev.innerHTML = icon('back'); prev.disabled = !n; prev.onclick = () => go(n - 1); } }
  /** Le bouton de la partie suivante dit laquelle. */
  const onward = (b: HTMLButtonElement) => { b.classList.toggle('cgo', !!R.then); if (R.then) b.innerHTML = `<b>${esc(R.next)}</b><small>${esc(R.then)}</small>`; else b.textContent = R.next; b.onclick = R.onNext; };
  function label(): void { const s = S[n], one = s.k === 'une'; nav.classList.toggle('two', one); prev.hidden = false; next.classList.remove('cgo');
    if (one) { prev.disabled = false; prev.className = 'btn'; if (S.length > 1) { onward(prev); next.textContent = 'Revoir'; next.onclick = () => go(1); } else { prev.textContent = 'Terminer'; prev.onclick = R.onEnd; onward(next); } return; }
    prev.className = 'btn'; prev.innerHTML = icon('back'); prev.disabled = !n; prev.onclick = () => go(n - 1); const end = n === S.length - 1; if (end) { onward(next); return; } next.textContent = s.k === 'ko' && S[n + 1]?.k === 'ok' ? 'Le bon coup' : S[n + 1]?.k === 'jeu' ? 'À toi' : S[n + 1]?.k === 'lu' ? 'Le coup tentant' : 'Suivant'; next.onclick = () => go(n + 1); }
  function go(k: number): void {
    stop(); n = k; const s = S[n]; arrow = null; sign = null; after = null; sienne = null; next.classList.add('pri'); $('.rl-s', host).hidden = false; $('#rBoard', host).classList.remove('mine');
    if (s.k === 'une') { line = R.sans; cut = line.length; target = line.length; R.head('');
      html = `<div class="rl-h">${nemesis(R.face)}<div><h1>${rich(St.h)}</h1><p>${esc(R.jab)}</p></div></div>${R.moments.length || R.wore ? `<div class="lids">${R.wore ? `<button type="button" data-go="${S.findIndex(v => v.k === 'us')}"><span class="lnv wa">${icon('trend')}</span><b>Petits coups <small>aucun n'est une faute</small></b><em>−${R.wore.s.lost} %</em></button>` : ''}${R.moments.map(m => `<button type="button" data-go="${S.findIndex(v => 'm' in v && v.m === m)}"><span class="lnv ${m.kind === 'found' ? 'ok' : 'ko'}">${icon(m.kind === 'found' ? 'check' : 'close')}</span><b>${rich(at(m.i, m.san))}${m.kind !== 'found' && m.good && m.good.uci !== m.uci ? ` <small>au lieu de ${rich(m.good.san)}</small>` : ''}${isReflex(m) ? '<small class="rfx">Un réflexe</small>' : m.kind === 'found' ? '<small class="rfx">Difficile, et trouvé</small>' : ''}</b>${m.kind === 'found' ? '' : `<em>−${Math.round(m.loss)} %</em>`}</button>`).join('')}</div>` : ''}<p class="lo">${esc([St.sub, ...R.facts].join(' '))}</p>`; paint(); show(target); return; }
    if (s.k === 'us') { const { s: u, plan: q } = R.wore!, v = u.pivot, g = v?.good; line = R.sans; cut = v ? v.i : line.length; target = cut; arrow = g ? { from: g.uci.slice(0, 2), to: g.uci.slice(2, 4), cls: 'ok' } : null; const y = v && g ? tryMove(new Chess(v.fen), g.san) : null, d = y ? does(v!.fen, y, true) : '';
      html = `<h2>Petits coups<em class="bad">${u.a} → ${u.b} %</em></h2><div class="lt ko"><p>Aucun n'est une faute. Ensemble : −${u.lost}\u00a0%.</p></div>${v && y ? `<div class="lt ok"><p>${u.times > 1 ? `${rich(said(y.san, y.color))} était bon ${u.times} fois, et tu ne l'as pas joué.` : `Il valait mieux ${rich(said(y.san, y.color))} que ${rich(said(v.san, y.color))}.`}${d && !/^(sort|met)/.test(d) ? ` Ce coup ${rich(d)}.` : ''}</p></div>` : ''}<div class="lr"><h3>À retenir</h3><p>${q ? `Il préparait ${rich(q)}. ` : ''}Rien d'attaqué ? Cherche ce qu'il ferait avec un coup de plus.</p></div>`; R.head('Ce qui a glissé'); paint(); show(target); return; }
    const m = s.m, bare = s.k === 'jeu'; $('.rl-s', host).hidden = bare; $('#rBoard', host).classList.toggle('mine', bare);
    if (s.k === 'jeu') { R.head('Rejoue la position'); html = ''; paint(); XS.available(false, 'L\'explorateur s\'ouvre après.'); next.classList.remove('pri'); next.textContent = 'Passer';
      play = replayMoment(board, m, { side: R.side, sans: R.sans, level: R.level, known: R.known, gauge: w => setChances(host, w), say: h => { X.className = 'lx k-jeu'; X.innerHTML = h; swapIn(X); }, done: (held, of) => { X.innerHTML = `<div class="rj-e"><b>${held}</b><span>réponse${held > 1 ? 's' : ''} tenue${held > 1 ? 's' : ''} sur ${of},<br>du premier coup</span></div><p>${held === of ? 'Tu connais la position, pas seulement le coup.' : isReflex(m) ? 'Refais-la, ou continue : elle reviendra.' : 'Refais-la tant que c\'est frais.'}</p><button type="button" class="btn" data-re>Recommencer</button>`; next.classList.add('pri'); label(); } }); return; }
    const Z = explained(R.side, m); cut = m.i; const hist = R.sans.slice(0, m.i);
    if (s.k === 'ko') { const tail = sanLine(m.fen, [m.uci, ...m.reply], 4), h = habit(m); line = [...hist, ...tail]; target = line.length; after = m.wa; sign = { at: cut + 1, s: signOf(m.loss) }; const c = new Chess(m.fen); tryMove(c, m.san); const f = c.fen(), r = m.reply[0] && tail.length > 1 ? tryMove(c, uciToObj(m.reply[0])) : null, d = r && dites(Z.ko, r.san), I = r && d != null ? ideeDe(f, r, d, !!r.captured) : null; if (I) sienne = { at: cut + (r!.captured ? 1 : 2), i: I };
      html = `<h2>${titre(esc(at(m.i, m.san)))}<em class="bad">${Math.round(m.wb)} → ${Math.round(m.wa)} %</em></h2><div class="lt ko">${Z.ko.map(t => `<p>${rich(t)}</p>`).join('')}</div>${h ? `<div class="rl-r">${nemesis('grin')}<p>${esc(h)}</p></div>` : ''}`; R.head('Ce qui coince'); }
    else if (s.k === 'lu') { const u = m.lure!, tail = sanLine(m.fen, [u.uci, ...u.reply], 4), L = troubles({ ...m, kind: 'miss', san: u.san, uci: u.uci, reply: u.reply, why: '', wa: u.wa, loss: m.wb - u.wa }), p = Math.max(1, Math.min(9, Math.round(u.p * 10))); line = [...hist, ...tail]; target = line.length; after = u.wa; sign = { at: cut + 1, s: signOf(m.wb - u.wa) };
      html = `<h2>${titre(esc(at(m.i, u.san)))}<em class="bad">${Math.round(m.wb)} → ${Math.round(u.wa)} %</em></h2><div class="lt ko">${L.map(t => `<p>${rich(t)}</p>`).join('')}</div><p class="lo">${p > 1 ? `${p} joueurs de ton niveau sur 10 le jouent ici.` : 'Un joueur de ton niveau sur 10 le joue ici.'}</p>`; R.head('Le coup tentant'); }
    else { after = m.wb; const tail = m.kind === 'found' ? R.sans.slice(m.i, m.i + 3) : sanLine(m.fen, [m.good!.uci, ...m.line.slice(1)], 3), g = m.good!; line = [...hist, ...tail]; target = line.length; const L = Z.ok, q = Z.rule; const y = m.menace && m.kind === 'found' ? sanLine(passed(m.fen), [m.menace], 1)[0] : ''; if (m.menace && y && L.some(t => /menaçait/.test(t) && dite([t], y) != null)) { const a = m.menace.slice(0, 2), b = m.menace.slice(2, 4); sienne = { at: cut, i: { genre: 'menace', traits: [{ from: a, to: b, knight: new Chess(m.fen).get(a as never)?.type === 'n' }], cadres: [b] } }; }
      html = `<h2>${titre(esc(at(m.i, g.san)))}${m.kind === 'found' ? '' : `<em class="ok">${Math.round(m.wb)} %</em>`}</h2><div class="lt ok">${L.map(t => `<p>${rich(t)}</p>`).join('')}${m.kind === 'found' && m.find != null ? `<p>${m.find < .07 ? 'Presque personne ne le trouve à ton niveau.' : `${Math.max(1, Math.round(m.find * 10))} joueur${Math.round(m.find * 10) > 1 ? 's' : ''} de ton niveau sur 10 le trouve${Math.round(m.find * 10) > 1 ? 'nt' : ''}.`}</p>` : ''}</div>${q ? `<div class="lr"><h3>À retenir</h3><p>${rich(q)}</p></div>` : ''}`; R.head(m.kind === 'found' ? 'Bien joué' : 'Le conseil'); }
    paint(); roll(cut, target);
  }
  /** Jouer d'ici : je reprends la partie à ce coup, contre lui, et je reviens quand je veux. */
  function resume(k: number): void {
    stop(); board.overlay({ badge: null, arrows: [] }); void board.idee(null); $('.rl-s', host).hidden = true; $('#rBoard', host).classList.add('mine'); XS.available(false, 'L\'explorateur s\'ouvre après.'); R.head('Tu joues d\'ici'); nav.classList.remove('two');
    const out = () => { stop(); $('.rl-s', host).hidden = false; $('#rBoard', host).classList.remove('mine'); R.head(''); XS.available(true); next.classList.add('pri'); walk(k); };
    next.classList.remove('pri'); next.textContent = 'Arrêter'; next.onclick = out; prev.className = 'btn'; prev.innerHTML = icon('back'); prev.disabled = false; prev.onclick = out;
    play = playFrom(board, { side: R.side, sans: line, level: R.level, known: R.known, gauge: w => setChances(host, w), say: h => { X.className = 'lx k-jeu'; X.innerHTML = h; swapIn(X); }, done: () => { next.textContent = 'Revenir'; next.classList.add('pri'); } }, k);
  }
  function paint(): void {
    strip.innerHTML = line.map((s, i) => { const f = line === R.sans ? firsts.get(i + 1) : undefined, z = sign?.at === i + 1 ? sign.s : f ? signOf(f.loss) : null; return `<button type="button" class="mc${i < cut ? '' : ' key'}" data-k="${i + 1}">${i % 2 ? (i === cut ? `<span class="n">${(i + 1) / 2}…</span>` : '') : `<span class="n">${i / 2 + 1}.</span>`}${move(s)}${z ? `<i class="sg-${z[1]}">${z[0]}</i>` : ''}</button>`; }).join('');
    X.className = `lx k-${S[n].k}`; X.innerHTML = html; X.scrollTop = 0; X.classList.toggle('sm', X.scrollHeight > X.clientHeight + 2); swapIn(X); label(); const bar = $('#rP', host), M = [...(R.wore ? [null] : []), ...R.moments]; bar.setAttribute('aria-label', `Étape ${n + 1} sur ${S.length}`);
    bar.innerHTML = M.map(m => { const I = S.flatMap((v, i) => ((m ? 'm' in v && v.m === m : v.k === 'us' || ('m' in v && v.m === R.wore!.s.pivot)) ? [i] : [])); return `<i style="flex:1"><u style="width:${100 * Math.max(0, Math.min(1, (n - I[0] + 1) / I.length))}%"></u></i>`; }).join(''); XS.available(true);
  }
  /** Le coup et sa suite se jouent, un par un. */
  function roll(from: number, to: number): void { if (calm() || from >= to) { show(to); return; } let k = from; const step = () => { if (dead) return; k++; show(k, true); if (k < to) timer = window.setTimeout(step, lu(950)); }, lu = (ms: number) => (k === sienne?.at ? 1700 : ms); show(k); timer = window.setTimeout(step, lu(700)); }
  $('#rB', host).onclick = () => walk(ply - 1); $('#rF', host).onclick = () => walk(ply + 1);
  strip.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (b) walk(+b.dataset.k!); };
  X.onclick = e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-re],[data-from]'); if (b?.dataset.from) resume(+b.dataset.from); else if (b) go(b.dataset.go ? +b.dataset.go : n); };
  const keys = (e: KeyboardEvent) => { if (XS.active() || play) return; if (e.key === 'ArrowLeft') walk(ply - 1); if (e.key === 'ArrowRight') walk(ply + 1); }; window.addEventListener('keydown', keys);
  go(0);
  return () => { dead = true; stop(); XS.destroy(); window.removeEventListener('keydown', keys); board.destroy(); host.remove(); };
}
