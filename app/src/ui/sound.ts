/** Les sons de l'app, tous fabriqués ici : les pièces, les notes, ce qu'on touche. Une règle : ronds, courts, jamais deux fois pareils. */
import type { Move } from '../core/chess';
let ac: AudioContext | null = null; let enabled = false;
/**
 * Sur iPhone, une page web joue ses sons même quand le téléphone est en silencieux et coupe la musique en cours.
 * La session audio « ambient » (Safari 16.4 et plus) fait respecter le bouton silencieux et laisse la musique jouer.
 */
function ambient() { try { const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s && s.type !== 'ambient') s.type = 'ambient'; } catch { /* navigateur sans session audio */ } }
ambient();
export const setSound = (on: boolean) => { enabled = on; if (!on && ac && ac.state === 'running') void ac.suspend(); };

/** Trois matières pour les pièces. Tout est fabriqué ici : aucun fichier à charger, le premier coup sonne tout de suite. */
export const SOUND_SETS = [['feutre', 'Feutre'], ['galet', 'Galet'], ['notes', 'Notes']] as const;
export type SoundSet = typeof SOUND_SETS[number][0];
let set: SoundSet = 'feutre';
/** Un choix inconnu (un ancien jeu de sons) : le feutre. Les pièces ne sont jamais muettes. */
export function setSoundSet(v: string): SoundSet { return set = SOUND_SETS.some(x => x[0] === v) ? v as SoundSet : 'feutre'; }
/**
 * Joue seulement si le son peut sortir tout de suite. Un contexte audio endormi (avant le premier appui, ou au retour
 * sur l'app) garde les sons en file et les lâche tous d'un coup au réveil : un bruit sans raison au prochain appui.
 * On tente donc de le réveiller, et on abandonne le son s'il ne se réveille pas dans l'instant.
 */
function live(a: AudioContext, play: () => void) {
  if (a.state === 'running') return play();
  const t0 = performance.now();
  a.resume().then(() => { if (a.state === 'running' && performance.now() - t0 < 150) play(); }).catch(() => { /* pas de geste : pas de son */ });
}
/** À appeler sur un geste de l'utilisateur : les navigateurs bloquent le son avant. */
export function unlockAudio(): AudioContext | null {
  if (!enabled) return null;
  ambient();
  if (!ac) { try { ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { return null; } }
  if (ac.state !== 'running') void ac.resume().catch(() => { /* pas encore de geste */ });
  return ac;
}
/**
 * Les notes de l'app : une lame de bois frappée doucement (une note, deux partiels qui s'éteignent vite), dans une petite pièce. Toujours la
 * même gamme de cinq notes : quoi qu'on joue, dans n'importe quel ordre, ça sonne juste. Plus basses que les pièces, jamais l'inverse.
 */
const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
let room: AudioNode | null = null, bus: AudioNode | null = null, hiss: AudioBuffer | null = null;
/** La sortie : au-delà d'un certain niveau, la courbe s'arrondit. Deux sons qui se croisent ne claquent pas, et chacun garde son volume. */
function out(a: AudioContext): AudioNode {
  if (bus && bus.context === a) return bus;
  const w = a.createWaveShaper(), c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * 1.6) / 1.6; } w.curve = c; w.connect(a.destination); return bus = w;
}
function space(a: AudioContext): AudioNode {
  if (room && room.context === a) return room;
  const inp = a.createGain(), lp = a.createBiquadFilter(), d = a.createDelay(.5), fb = a.createGain(), wet = a.createGain(); lp.type = 'lowpass'; lp.frequency.value = 4200; d.delayTime.value = .17; fb.gain.value = .22; wet.gain.value = .26;
  inp.connect(lp); lp.connect(out(a)); lp.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(out(a)); return room = inp;
}
/** Un peu de hasard : le même son deux fois de suite fatigue, deux sons voisins non. */
const near = (v: number, r: number) => v * (1 + (Math.random() * 2 - 1) * r);
/**
 * Une chose posée sur une autre : un corps dont la note tombe vite (le « toc »), une résonance au-dessus, et un souffle très court (le contact).
 * `f` : la hauteur du corps ; `len` : combien il dure ; `air` : la part de souffle ; `top` : ce qu'on garde d'aigu.
 */
function knock(f: number, vol: number, o: { len?: number; air?: number; top?: number; delay?: number } = {}) {
  const a = enabled ? unlockAudio() : null; if (!a) return; const { len = .085, air = .3, top = 2600, delay = 0 } = o;
  live(a, () => { const t = a.currentTime + delay, lp = a.createBiquadFilter(), v = near(vol, .08), f0 = near(f, .025); lp.type = 'lowpass'; lp.frequency.value = top; lp.Q.value = .5; lp.connect(out(a));
    for (const [k, g, d] of [[1, 1, len], [2.43, .34, len * .45], [4.1, .12, len * .22]]) { const s = a.createOscillator(), e = a.createGain(); s.type = 'sine'; s.frequency.setValueAtTime(f0 * k * 1.55, t); s.frequency.exponentialRampToValueAtTime(f0 * k, t + .016); e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(v * g, t + .0025); e.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(e); e.connect(lp); s.start(t); s.stop(t + d + .01); }
    if (!hiss) { hiss = a.createBuffer(1, Math.floor(a.sampleRate * .05), a.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const n = a.createBufferSource(), bp = a.createBiquadFilter(), e = a.createGain(); n.buffer = hiss; bp.type = 'bandpass'; bp.frequency.value = top * .8; bp.Q.value = .7; e.gain.setValueAtTime(v * air, t); e.gain.exponentialRampToValueAtTime(.0001, t + .018); n.connect(bp); bp.connect(e); e.connect(lp); n.start(t, Math.random() * .02, .025); });
}
/** Une pièce lourde sonne plus bas. */
const BODY: Record<string, number> = { p: 560, n: 500, b: 480, r: 430, q: 400, k: 380 };
/** Pose une pièce. `him` : la sienne, un peu plus basse et plus loin. */
function place(piece: string, col: number, him: boolean, delay = 0, gain = 1) {
  const f = (BODY[piece] ?? 500) * (him ? .88 : 1), v = gain * (him ? .72 : 1);
  if (set === 'galet') knock(f * 1.75, .2 * v, { len: .06, air: .22, top: 5200, delay });
  else if (set === 'notes') { knock(f, .1 * v, { len: .05, delay }); pluck(SCALE[col] * (him ? .5 : 1), .075 * v, delay + .004, .42); }
  else knock(f, .3 * v, { delay });
}
function pluck(f: number, vol = .13, delay = 0, len = .6) {
  const a = enabled ? unlockAudio() : null; if (!a) return;
  live(a, () => { const t = a.currentTime + delay, to = space(a);
    for (const [k, g, d] of [[1, 1, len], [3, .16, len * .35], [6.2, .05, .06]]) { const o = a.createOscillator(), e = a.createGain(); o.type = 'sine'; o.frequency.value = f * k; e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(vol * g, t + .004); e.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(e); e.connect(to); o.start(t); o.stop(t + d + .02); } });
}
/** Une petite vibration, sur les téléphones qui savent. Suit le réglage du son. */
const buzz = (p: number | number[]) => { if (enabled) try { navigator.vibrate?.(p); } catch { /* pas de vibreur */ } };
/** Combien de bons coups de suite : chacun monte d'une note. Une erreur, ou une minute sans rien, et on repart du bas. */
let run = 0, ranAt = 0;
export const SFX = {
  /** Une pièce se soulève : à peine un frôlement. */
  lift: () => knock(900, .035, { len: .03, air: .9, top: 3000 }),
  /** Un bouton, un lien : une touche en feutre. L'action principale est plus ronde, revenir en arrière plus bas. */
  tap: (k: 'main' | 'soft' | 'back' = 'soft') => k === 'main' ? knock(330, .13, { len: .07, air: .2, top: 1800 }) : knock(k === 'back' ? 420 : 620, .055, { len: .035, air: .35, top: 2200 }),
  /** Les trois onglets, trois hauteurs. */
  tab: (i: number) => knock([520, 585, 655][i] ?? 520, .075, { len: .05, air: .25, top: 2200 }),
  /** L'aperçu d'une matière, dans Réglages : son coup, ma prise, puis les notes. */
  taste: () => { place('n', 5, true); place('p', 3, true, .3, .5); place('n', 4, false, .345); run = 0; setTimeout(() => SFX.found(), 750); },
  /** Trouvé : deux notes, après le bruit de la pièce. */
  found: () => { const now = Date.now(); if (now - ranAt > 60_000) run = 0; ranAt = now; const k = Math.min(run++, SCALE.length - 3); pluck(SCALE[k], .11, .09); pluck(SCALE[k + 2], .13, .19, .8); buzz(12); },
  /** Refusé : une note basse et étouffée. Ça dit non, ça ne punit pas. */
  bad: () => { run = 0; pluck(146.8, .16, 0, .22); buzz([8, 50, 8]); },
  /** Fini sans faute : la gamme monte, et se pose. */
  done: () => { [0, 2, 4, 5].forEach((k, i) => pluck(SCALE[k], .11, i * .1, .7)); pluck(SCALE[0] / 2, .1, .4, 1.2); },
  /** Le bilan : la séance se rejoue, une note par position, au rythme des courbes qui arrivent. Une ratée reste en bas. */
  recap: (ok: boolean[], gap = .16) => { let k = 0; run = 0; ok.forEach((v, i) => (v ? pluck(SCALE[k++], .11, .1 + i * gap, .7) : pluck(196, .09, .1 + i * gap, .2))); if (ok.length && ok.every(Boolean)) [0, 2, 5].forEach(x => pluck(SCALE[x], .09, .25 + ok.length * gap, 1.4)); },
  /** Un coup se pose. `him` : c'est l'adversaire. `wait` : le temps que la pièce glisse, pour sonner quand elle arrive. `hand` : joué au doigt, ça vibre. */
  forMove(m: Pick<Move, 'san' | 'flags' | 'captured' | 'piece' | 'to'>, him = false, wait = 0, hand = false) {
    const col = m.to.charCodeAt(0) - 97, at = wait / 1000;
    // une prise : la pièce prise bascule, puis la mienne prend sa place
    if (m.captured) { place(m.captured, col, !him, at, .5); place(m.piece, col, him, at + .045, 1.12); } else place(m.piece, col, him, at);
    if (m.flags.includes('k') || m.flags.includes('q')) place('r', col, him, at + .11, .8);
    if (m.flags.includes('p')) [2, 4, 5].forEach((k, i) => pluck(SCALE[k], .07, at + .08 + i * .07, .5));
    if (m.san.includes('#')) { pluck(SCALE[0] / 2, .12, at + .09, 1.3); pluck(SCALE[3] / 2, .08, at + .13, 1.3); } else if (m.san.includes('+')) pluck(SCALE[5], .05, at + .06, .35);
    if (hand) buzz(m.captured ? 14 : 8);
  },
};
/** Ce qu'on touche répond, partout : un onglet, un bouton, une ligne. Pas sur l'échiquier, qui a ses propres sons. */
export function touchSounds(root: Document): void {
  root.addEventListener('click', e => { const t = (e.target as HTMLElement).closest<HTMLElement>('a[href],button,summary,label'); if (!enabled || !t || t.closest('.board,[data-snd]') || (t as HTMLButtonElement).disabled || t.getAttribute('aria-disabled') === 'true' || (t.tagName === 'LABEL' && e.detail === 0)) return;
    const tabs = t.closest('.tabs'); if (tabs) SFX.tab([...tabs.querySelectorAll('a')].indexOf(t as HTMLAnchorElement)); else SFX.tap(t.matches('.btn.pri') ? 'main' : t.id === 'back' ? 'back' : 'soft'); }, { capture: true, passive: true });
}

if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { if (enabled && ac && ac.state !== 'running') void ac.resume().catch(() => { /* refusé */ }); }, { capture: true, passive: true });
