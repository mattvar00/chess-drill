/** Sons synthétisés (aucun fichier audio). */
import type { Move } from '../core/chess';
let ac: AudioContext | null = null; let enabled = false;
/**
 * Sur iPhone, une page web joue ses sons même quand le téléphone est en silencieux et coupe la musique en cours.
 * La session audio « ambient » (Safari 16.4 et plus) fait respecter le bouton silencieux et laisse la musique jouer.
 */
function ambient() { try { const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s && s.type !== 'ambient') s.type = 'ambient'; } catch { /* navigateur sans session audio */ } }
ambient();
export const setSound = (on: boolean) => { enabled = on; if (!on && ac && ac.state === 'running') void ac.suspend(); };

/**
 * Jeux de sons pour les coups. « classique » : pièces sur un plateau en bois, enregistrées (PyChess, GPLv3).
 * « sfx », « piano » et « nes » : fichiers de Lichess (AGPLv3+). Voir public/sound/LICENSE.md.
 * « bois » : synthèse maison. « perso » : tes propres fichiers, gardés sur cet appareil seulement.
 */
export const SOUND_SETS = [['classique', 'Classique : bois, enregistré'], ['sfx', 'Lichess, effets'], ['piano', 'Lichess, piano'], ['nes', 'Lichess, 8 bits'], ['bois', 'Synthèse'], ['perso', 'Tes fichiers']] as const;
export type SoundSet = typeof SOUND_SETS[number][0];
const PERSO = 'cd_sound_';
let set: SoundSet = 'classique';
const bufs = new Map<string, AudioBuffer | null>();
/** Fichier perso (adresse « data: ») pour « Move » ou « Capture », ou vide. */
export const persoSound = (k: 'Move' | 'Capture') => { try { return localStorage.getItem(PERSO + k) || ''; } catch { return ''; } };
export function setPersoSound(k: 'Move' | 'Capture', dataUrl: string) { try { if (dataUrl) localStorage.setItem(PERSO + k, dataUrl); else localStorage.removeItem(PERSO + k); } catch { /* stockage plein ou bloqué */ } bufs.delete('perso' + k); preload(); }
export function setSoundSet(s: string) { set = (SOUND_SETS.some(x => x[0] === s) ? s : 'classique') as SoundSet; preload(); }
function preload() {
  const a = ac; if (!a || set === 'bois') return;
  for (const k of ['Move', 'Capture', 'Check'] as const) {
    const id = set + k; if (bufs.has(id)) continue; bufs.set(id, null);
    const url = set === 'perso' ? (k === 'Check' ? persoSound('Move') : persoSound(k)) : `./sound/${set}/${k}.${set === 'classique' ? 'wav' : 'mp3'}`; if (!url) continue;
    fetch(url).then(r => r.arrayBuffer()).then(b => a.decodeAudioData(b)).then(d => { bufs.set(id, d); }).catch(() => { bufs.delete(id); });
  }
}
/** Joue un son du jeu choisi ; renvoie false seulement pour le jeu « synthèse », qui n'a pas de fichier. */
function sample(k: 'Move' | 'Capture' | 'Check', vol = 1): boolean {
  if (set === 'bois') return false; const a = enabled ? unlockAudio() : null; if (!a) return true;
  const b = bufs.get(set + k) ?? (k === 'Check' ? bufs.get(set + 'Move') : null); if (!b) { preload(); return true; }   // pas encore chargé : on se tait. Le son de secours, plus fort, surprenait au premier coup
  live(a, () => { const src = a.createBufferSource(), g = a.createGain(); src.buffer = b; g.gain.value = vol; src.connect(g); g.connect(a.destination); src.start(); }); return true;
}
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
  if (!bufs.size) preload();
  return ac;
}
function tone(f: number, dur: number, type: OscillatorType = 'triangle', vol = 0.18, delay = 0) {
  const a = enabled ? unlockAudio() : null; if (!a) return;
  live(a, () => { const t = a.currentTime + delay; const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02); });
}
/**
 * Pièce posée sur un plateau : un « toc » de bois très court. Synthèse modale : quelques résonances (sinusoïdes)
 * qui s'éteignent en quelques millisecondes, plus une attaque de bruit d'une milliseconde. Pas de grave : l'énergie
 * reste entre 300 Hz et 1 kHz pour un coup, plus haut et un peu plus long pour une prise, comme sur les sites d'échecs.
 */
let click: AudioBuffer | null = null;
function tock(modes: readonly (readonly [number, number, number])[], vol = 0.5, delay = 0, attack = 0.25) {
  const a = enabled ? unlockAudio() : null; if (!a) return;
  live(a, () => { const t = a.currentTime + delay;
  const out = a.createGain(); out.gain.value = vol; out.connect(a.destination);
  for (const [f, decay, g] of modes) {   // fréquence (Hz), extinction (s), poids
    const o = a.createOscillator(), og = a.createGain(); o.type = 'sine'; o.frequency.value = f;
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(g, t + 0.0015); og.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + decay + 0.01);
  }
  if (!click) { click = a.createBuffer(1, Math.floor(a.sampleRate * 0.004), a.sampleRate); const d = click.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2); }
  const n = a.createBufferSource(), hp = a.createBiquadFilter(), ng = a.createGain(); n.buffer = click; hp.type = 'bandpass'; hp.frequency.value = 2200; hp.Q.value = 0.8; ng.gain.value = attack;
  n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t);
  });
}
const MOVE = [[560, 0.022, 0.9], [830, 0.016, 0.6], [1240, 0.010, 0.35], [380, 0.018, 0.25]] as const;
const TAKE = [[1350, 0.045, 0.8], [1880, 0.035, 0.55], [2650, 0.025, 0.3], [900, 0.03, 0.35]] as const;
/**
 * Les notes de l'app : une lame de bois frappée doucement (une note, deux partiels qui s'éteignent vite), dans une petite pièce. Toujours la
 * même gamme de cinq notes : quoi qu'on joue, dans n'importe quel ordre, ça sonne juste. Plus basses que le bruit des pièces, jamais l'inverse.
 */
const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5];
let room: AudioNode | null = null;
function space(a: AudioContext): AudioNode {
  if (room && room.context === a) return room;
  const inp = a.createGain(), lp = a.createBiquadFilter(), d = a.createDelay(.5), fb = a.createGain(), wet = a.createGain(); lp.type = 'lowpass'; lp.frequency.value = 4200; d.delayTime.value = .17; fb.gain.value = .22; wet.gain.value = .26;
  inp.connect(lp); lp.connect(a.destination); lp.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(a.destination); return room = inp;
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
  move: () => { if (!sample('Move')) tock(MOVE, 1.5); },
  capture: () => { if (!sample('Capture')) { tock(TAKE, 0.65, 0, 0.4); tock(MOVE, 0.7, 0.012); } },
  check: () => { if (!sample('Check')) { tock(MOVE, 1.5); tone(988, 0.1, 'sine', 0.05, 0.03); } },
  castle: () => { if (!sample('Move')) { tock(MOVE, 1.4); tock(MOVE, 1.2, 0.09); } },
  /** Trouvé : deux notes, après le bruit de la pièce. */
  found: () => { const now = Date.now(); if (now - ranAt > 60_000) run = 0; ranAt = now; const k = Math.min(run++, SCALE.length - 3); pluck(SCALE[k], .11, .09); pluck(SCALE[k + 2], .13, .19, .8); buzz(12); },
  /** Refusé : une note basse et étouffée. Ça dit non, ça ne punit pas. */
  bad: () => { run = 0; pluck(146.8, .16, 0, .22); buzz([8, 50, 8]); },
  /** Fini sans faute : la gamme monte, et se pose. */
  done: () => { [0, 2, 4, 5].forEach((k, i) => pluck(SCALE[k], .11, i * .1, .7)); pluck(SCALE[0] / 2, .1, .4, 1.2); },
  /** Le bilan : la séance se rejoue, une note par position, au rythme des courbes qui arrivent. Une ratée reste en bas. */
  recap: (ok: boolean[], gap = .16) => { let k = 0; run = 0; ok.forEach((v, i) => (v ? pluck(SCALE[k++], .11, .1 + i * gap, .7) : pluck(196, .09, .1 + i * gap, .2))); if (ok.length && ok.every(Boolean)) [0, 2, 5].forEach(x => pluck(SCALE[x], .09, .25 + ok.length * gap, 1.4)); },
  forMove(m: Pick<Move, 'san' | 'flags' | 'captured'>) {
    if (m.san.includes('+') || m.san.includes('#')) SFX.check(); else if (m.flags.includes('k') || m.flags.includes('q')) SFX.castle(); else if (m.captured) SFX.capture(); else SFX.move();
  },
};

if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { if (enabled && ac && ac.state !== 'running') void ac.resume().catch(() => { /* refusé */ }); }, { capture: true, passive: true });
