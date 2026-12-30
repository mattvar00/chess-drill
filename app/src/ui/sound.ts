/** Les sons de l'app. Une seule matière partout : une pièce de bois qu'on pose. Un « tic » net, un corps très court, presque rien après. Jamais deux fois pareil. */
import type { Move } from '../core/chess';
import pieces from '../assets/pieces.wav?url';
let ac: AudioContext | null = null; let enabled = false;
/**
 * Sur iPhone, une page web joue ses sons même quand le téléphone est en silencieux et coupe la musique en cours.
 * La session audio « ambient » (Safari 16.4 et plus) fait respecter le bouton silencieux et laisse la musique jouer.
 */
function ambient() { try { const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s && s.type !== 'ambient') s.type = 'ambient'; } catch { /* navigateur sans session audio */ } }
ambient();
export const setSound = (on: boolean) => { enabled = on; if (on) load(); if (!on && ac && ac.state === 'running') void ac.suspend(); };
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
  load();
  return ac;
}
/** La famille de sons, bout à bout dans un seul fichier (fabriqué par scripts/sons.py) : pour chacun, ses versions, [début, durée] en secondes. */
const CUES = {
  move: [[0.0, 0.15], [0.16, 0.15], [0.32, 0.15], [0.48, 0.15], [0.64, 0.15], [0.8, 0.15]],
  cap: [[0.96, 0.23], [1.2, 0.23], [1.44, 0.23], [1.68, 0.23]],
  castle: [[1.92, 0.33], [2.26, 0.33]],
  check: [[2.6, 0.23], [2.84, 0.23]],
  promo: [[3.08, 0.33]],
  mate: [[3.42, 0.52]],
  note: [[3.95, 0.33]],
  bad: [[4.29, 0.26]],
} satisfies Record<string, [number, number][]>;
type Cue = keyof typeof CUES;
let file: AudioBuffer | null = null, asked = false, last = '';
/** Chargé dès l'ouverture, sans attendre un geste (un contexte hors ligne sait décoder) : le premier coup sonne déjà. */
function load() { if (asked || typeof OfflineAudioContext === 'undefined') return; asked = true; fetch(pieces).then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then(b => { file = b; }).catch(() => { asked = false; }); }
/** Un peu de hasard : le même son deux fois de suite fatigue, deux sons voisins non. */
const near = (v: number, r: number) => v * (1 + (Math.random() * 2 - 1) * r);
/** Joue un son de la famille, jamais deux fois de suite la même version. `rate` : plus haut ou plus grave ; `skip` : commence plus loin. Une note garde sa hauteur juste. */
function play(cue: Cue, { at = 0, vol = 1, rate = 1, skip = 0 } = {}): void {
  const a = enabled ? unlockAudio() : null, b = file; if (!a || !b) return;   // pas encore chargé : on se tait
  const l: [number, number][] = CUES[cue]; let i: number; do i = Math.floor(Math.random() * l.length); while (l.length > 1 && cue + i === last); last = cue + i;
  live(a, () => { const s = a.createBufferSource(), g = a.createGain(), free = cue !== 'note'; s.buffer = b; s.playbackRate.value = free ? near(rate, .015) : rate; g.gain.value = free ? near(vol, .06) : vol;
    s.connect(g); g.connect(a.destination); s.start(a.currentTime + at, l[i][0] + skip, l[i][1] - skip); });
}
/** Une pièce lourde sonne un rien plus bas. */
const WEIGHT: Record<string, number> = { p: 1.03, n: 1.01, b: 1, r: .985, q: .975, k: .97 };
/** Les bonnes réponses montent une gamme de cinq notes, puis restent en haut. */
const up = (k: number) => .8 * 2 ** ([0, 2, 4, 5, 7][Math.min(k, 4)] / 12);
/** Une petite vibration, sur les téléphones qui savent. Suit le réglage du son. */
const buzz = (p: number | number[]) => { if (enabled) try { navigator.vibrate?.(p); } catch { /* pas de vibreur */ } };
/** Combien de bons coups de suite : chacun sonne un peu plus haut. Une erreur, ou une minute sans rien, et on repart du bas. */
let run = 0, ranAt = 0;
export const SFX = {
  /** L'aperçu, dans Réglages : son coup, le mien, une prise. */
  taste: () => { play('move', { vol: .64, rate: .97 }); play('move', { at: .4 }); play('cap', { at: .8 }); },
  /** Trouvé : après le bruit de la pièce, deux notes de bois qui montent. */
  found: () => { const now = Date.now(); if (now - ranAt > 60_000) run = 0; ranAt = now; const r = up(run++); play('note', { at: .11, rate: r }); play('note', { at: .2, rate: r * 4 / 3 }); buzz(12); },
  /** Refusé : deux coups sourds. Ça dit non, ça ne punit pas. */
  bad: () => { run = 0; play('bad'); buzz([8, 50, 8]); },
  /** Fini sans faute : trois notes montent, et une pièce se pose. */
  done: () => { [0, 2, 4].forEach((k, i) => play('note', { at: i * .09, rate: up(k) })); play('note', { at: .27, rate: up(4) * 4 / 3 }); play('move', { at: .27 }); },
  /** Le bilan : la séance se rejoue, une note par position, au rythme des courbes qui arrivent. Une ratée fait un coup sourd. */
  recap: (ok: boolean[], gap = .16) => { let k = 0; run = 0; ok.forEach((v, i) => (v ? play('note', { at: .1 + i * gap, rate: up(k++) }) : play('move', { at: .1 + i * gap, rate: .6, vol: .7 }))); if (ok.length && ok.every(Boolean)) play('note', { at: .1 + ok.length * gap, rate: up(4) * 4 / 3 }); },
  /**
   * Un coup se pose, et chaque sorte de coup a son son. `him` : c'est l'adversaire, un peu plus bas et plus loin. `wait` : le temps que la pièce glisse,
   * pour sonner quand elle arrive ; le roque, lui, contient déjà sa glissade. `hand` : joué au doigt, ça vibre.
   */
  forMove(m: Pick<Move, 'san' | 'flags' | 'captured' | 'piece' | 'to'>, him = false, wait = 0, hand = false) {
    const castle = m.flags.includes('k') || m.flags.includes('q');
    const cue: Cue = m.san.includes('#') ? 'mate' : m.flags.includes('p') ? 'promo' : castle ? 'castle' : m.san.includes('+') ? 'check' : m.captured ? 'cap' : 'move';
    play(cue, { at: cue === 'castle' ? 0 : wait / 1000, vol: him && cue !== 'mate' ? .64 : 1, rate: (WEIGHT[m.piece] ?? 1) * (him ? .97 : 1), skip: cue === 'castle' && !wait ? .084 : 0 });
    if (hand) buzz(m.captured ? 14 : 8);
  },
};

/** Au premier appui, où qu'il soit : le son se réveille et se charge, prêt pour le premier coup. */
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { unlockAudio(); }, { capture: true, passive: true });
