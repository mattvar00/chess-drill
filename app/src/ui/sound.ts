/** Les sons de l'app. Une seule matière partout : une pièce d'échecs en feutre qu'on pose. Doux, courts, jamais deux fois pareils. */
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
/** De vraies pièces posées sur un plateau (JJTaynos, Freesound, CC0 ; voir scripts/sons.py) : neuf coups puis quatre prises, bout à bout. */
const SLOT = .16, COUPS = 9, PRISES = 4;
let takes: AudioBuffer | null = null, asked = false, last = -1;
/** Chargé dès l'ouverture, sans attendre un geste (un contexte hors ligne sait décoder) : le premier coup sonne déjà. */
function load() { if (asked || typeof OfflineAudioContext === 'undefined') return; asked = true; fetch(pieces).then(r => r.arrayBuffer()).then(b => new OfflineAudioContext(1, 1, 44100).decodeAudioData(b)).then(b => { takes = b; }).catch(() => { asked = false; }); }
/** Un peu de hasard : le même son deux fois de suite fatigue, deux sons voisins non. */
const near = (v: number, r: number) => v * (1 + (Math.random() * 2 - 1) * r);
/** Pose une pièce. `rate` : plus haut ou plus grave ; `vol` : 1 = un de mes coups ; `prise` : les enregistrements des prises. Jamais deux fois de suite le même. */
function tap(rate = 1, vol = 1, delay = 0, prise = false): void {
  const a = enabled ? unlockAudio() : null, b = takes; if (!a || !b) return;   // pas encore chargé : on se tait
  let n: number; do n = prise ? COUPS + Math.floor(Math.random() * PRISES) : Math.floor(Math.random() * COUPS); while (n === last); last = n;
  live(a, () => { const t = a.currentTime + delay, s = a.createBufferSource(), g = a.createGain(), lp = a.createBiquadFilter();
    s.buffer = b; s.playbackRate.value = near(rate, .02); g.gain.value = near(vol, .1) * .27; lp.type = 'lowpass'; lp.Q.value = .4; lp.frequency.value = near(2100, .3) * Math.max(1, rate);   // la main n'appuie jamais pareil : un peu plus mat, un peu plus clair
    s.connect(lp); lp.connect(g); g.connect(a.destination); s.start(t, n * SLOT, SLOT); });
}
/** Une pièce lourde sonne un peu plus bas. */
const WEIGHT: Record<string, number> = { p: 1.08, n: 1.02, b: 1, r: .95, q: .92, k: .9 };
/** Les bonnes réponses montent par petits pas (demi-tons au-dessus du coup normal). */
const up = (k: number) => 1.15 * 2 ** (Math.min(k, 6) / 12);
/** Une petite vibration, sur les téléphones qui savent. Suit le réglage du son. */
const buzz = (p: number | number[]) => { if (enabled) try { navigator.vibrate?.(p); } catch { /* pas de vibreur */ } };
/** Combien de bons coups de suite : chacun sonne un peu plus haut. Une erreur, ou une minute sans rien, et on repart du bas. */
let run = 0, ranAt = 0;
export const SFX = {
  /** L'aperçu, dans Réglages : son coup, le mien, une prise. */
  taste: () => { tap(.96, .8); tap(1.04, 1, .4); SFX.forMove({ san: 'Nxe5', flags: 'c', captured: 'p', piece: 'n', to: 'e5' }, false, 800); },
  /** Trouvé : deux petits coups qui montent, après le bruit de la pièce. */
  found: () => { const now = Date.now(); if (now - ranAt > 60_000) run = 0; ranAt = now; const k = run++; tap(up(k), .6, .11); tap(up(k) * 1.12, .75, .19); buzz(12); },
  /** Refusé : un coup sourd. Ça dit non, ça ne punit pas. */
  bad: () => { run = 0; tap(.62, 1.1); buzz([8, 50, 8]); },
  /** Fini sans faute : quatre petits coups montent, et le dernier se pose. */
  done: () => { [0, 2, 4].forEach((k, i) => tap(up(k), .6, i * .09)); tap(.8, 1, .32, true); },
  /** Le bilan : la séance se rejoue, un coup par position, au rythme des courbes qui arrivent. Une ratée reste en bas. */
  recap: (ok: boolean[], gap = .16) => { let k = 0; run = 0; ok.forEach((v, i) => (v ? tap(up(k++), .65, .1 + i * gap) : tap(.66, .7, .1 + i * gap))); if (ok.length && ok.every(Boolean)) tap(.8, 1, .22 + ok.length * gap, true); },
  /**
   * Un coup se pose. Chaque sorte de coup a son geste : la prise fait deux temps, le roque pose le roi puis la tour, l'échec tape une seconde fois,
   * plus haut, la promotion monte, le mat se pose lourdement. `him` : c'est l'adversaire, un peu plus loin. `wait` : le temps que la pièce glisse,
   * pour sonner quand elle arrive. `hand` : joué au doigt, ça vibre.
   */
  forMove(m: Pick<Move, 'san' | 'flags' | 'captured' | 'piece' | 'to'>, him = false, wait = 0, hand = false) {
    const at = wait / 1000, v = him ? .75 : 1, r = (WEIGHT[m.piece] ?? 1) * (him ? .96 : 1);
    if (m.captured) { tap((WEIGHT[m.captured] ?? 1) * 1.15, .4 * v, at); tap(r, 1.1 * v, at + .04, true); } else tap(r, v, at);
    if (m.flags.includes('k') || m.flags.includes('q')) tap(WEIGHT.r, .8 * v, at + .12);
    if (m.flags.includes('p')) { tap(1.25, .55 * v, at + .1); tap(1.5, .65 * v, at + .18); }
    if (m.san.includes('#')) tap(.6, 1.2, at + .15, true); else if (m.san.includes('+')) tap(1.38, .5 * v, at + .085);
    if (hand) buzz(m.captured ? 14 : 8);
  },
};

/** Au premier appui, où qu'il soit : le son se réveille et se charge, prêt pour le premier coup. */
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { unlockAudio(); }, { capture: true, passive: true });
