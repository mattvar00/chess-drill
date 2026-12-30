/** Les sons : le bruit des pièces (fichiers), et les notes de l'app (synthèse). */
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
 * Jeux de sons pour les coups. « Bois » : pièces enregistrées (PyChess, GPLv3). « Net », « Piano » et « 8 bits » : Lichess (AGPLv3+).
 * Voir public/sound/LICENSE.md. « perso » : des fichiers choisis autrefois sur cet appareil ; toujours joués s'ils y sont.
 */
export const SOUND_SETS = [['classique', 'Bois'], ['sfx', 'Net'], ['piano', 'Piano'], ['nes', '8 bits']] as const;
type SoundSet = typeof SOUND_SETS[number][0] | 'perso';
const PERSO = 'cd_sound_';
let set: SoundSet = 'classique';
const bufs = new Map<string, AudioBuffer | null>();
/** Fichier perso (adresse « data: ») pour « Move » ou « Capture », ou vide. */
const persoSound = (k: 'Move' | 'Capture') => { try { return localStorage.getItem(PERSO + k) || ''; } catch { return ''; } };
/** Un jeu inconnu, ou « perso » sans fichier : le bois. Sinon les pièces seraient muettes. */
export function setSoundSet(v: string): SoundSet { set = SOUND_SETS.some(x => x[0] === v) || (v === 'perso' && persoSound('Move')) ? v as SoundSet : 'classique'; preload(); return set; }
function preload() {
  const a = ac; if (!a) return;
  for (const k of ['Move', 'Capture', 'Check'] as const) {
    const id = set + k; if (bufs.has(id)) continue; bufs.set(id, null);
    const url = set === 'perso' ? (k === 'Check' ? persoSound('Move') : persoSound(k)) : `./sound/${set}/${k}.${set === 'classique' ? 'wav' : 'mp3'}`; if (!url) continue;
    fetch(url).then(r => r.arrayBuffer()).then(b => a.decodeAudioData(b)).then(d => { bufs.set(id, d); }).catch(() => { bufs.delete(id); });
  }
}
/** Joue un son du jeu choisi. */
function sample(k: 'Move' | 'Capture' | 'Check', vol = 1, delay = 0): void {
  const a = enabled ? unlockAudio() : null; if (!a) return;
  const b = bufs.get(set + k) ?? (k === 'Check' ? bufs.get(set + 'Move') : null); if (!b) { preload(); return; }   // pas encore chargé : on se tait. Le son de secours, plus fort, surprenait au premier coup
  live(a, () => { const src = a.createBufferSource(), g = a.createGain(); src.buffer = b; g.gain.value = vol; src.connect(g); g.connect(a.destination); src.start(a.currentTime + delay); });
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
  move: () => sample('Move'),
  capture: () => sample('Capture'),
  check: () => sample('Check'),
  castle: () => { sample('Move'); sample('Move', .8, .09); },
  /** L'aperçu d'un jeu de sons, dans Réglages : un coup, une prise, puis les notes. */
  taste: () => { sample('Move'); sample('Capture', 1, .38); run = 0; setTimeout(() => SFX.found(), 700); },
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
