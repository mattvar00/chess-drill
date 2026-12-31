/**
 * La voix du Némésis. Il chambre, il n'explique pas : les coups, les chiffres et les raisons viennent de l'analyse, jamais d'ici.
 * Il parle quatre fois au plus : au début, quand je tombe dans son piège, quand je l'évite, à la fin. Jamais la même phrase deux fois de suite.
 */
export type Occasion = 'debut' | 'aide' | 'theorie' | 'piege' | 'prevu' | 'surpris' | 'evite' | 'gagne' | 'perdu' | 'bilanOk' | 'bilanKo' | 'bilanMix';
/** `coup` : le coup dont il parle ; `fois`, `sur` : combien de fois je l'ai joué ici, et sur combien de parties. */
export interface Facts { coup?: string; fois?: number; sur?: number }
type Line = string | ((f: Facts) => string | null);
/** Une phrase qui cite mes parties ne se dit que si elles sont assez nombreuses pour que ce soit vrai. */
const real = (t: (f: Required<Facts>) => string): Line => f => (f.coup && (f.fois ?? 0) >= 2 && (f.sur ?? 0) >= 3 ? t(f as Required<Facts>) : null);

const SAY: Record<Occasion, Line[]> = {
  debut: ['J\'ai relu toutes tes parties. Toi aussi, j\'espère.', 'Je sais déjà où ça va casser. Joue.', 'Prends ton temps. Ça ne changera rien.', 'J\'ai un coup de toi en tête. On verra si tu me déçois.', 'Installe-toi. J\'ai préparé quelque chose.', 'Tu joues, je coche.'],
  aide: ['Tu demandes à ton cheval ? Je le note.', 'Un conseil. Je pensais jouer contre toi.', 'Bien soufflé. Celui-là compte pour lui.', 'Vous êtes deux maintenant ? Ça ne suffira pas.'],
  theorie: ['Ton cours, et moi en face. On va voir qui l\'a lu.', 'Montre-moi que tu as révisé.', 'La théorie. Longue. J\'espère que tu as dormi.'],
  piege: [real(f => `${f.coup}. ${f.fois} fois en ${f.sur} parties. Je n'ai même plus besoin de réfléchir.`), real(f => `Encore ${f.coup}. Ça fait ${f.fois + 1} fois. J'ai arrêté d'être surpris.`), f => `${f.coup}. Merci, je l'avais déjà noté.`, 'Pile où je t\'attendais.', 'Tu vois, on se comprend.', f => `Je me demandais si tu oserais ${f.coup}. Je me demandais pour rien.`],
  prevu: ['Celui-là, je l\'avais vu venir.', 'C\'est ce que j\'aurais parié.', 'Prévisible. Pas bon, mais prévisible.'],
  surpris: ['Ça, je ne l\'avais pas prévu. Tu innoves.', 'Même moi je n\'aurais pas osé te le souhaiter.', 'Une erreur inédite. Je l\'ajoute à ma liste.'],
  evite: [f => `J'attendais ${f.coup}. Bon.`, real(f => `D'habitude tu joues ${f.coup}. Qui t'a prévenu ?`), f => `Pas ${f.coup} ? Je vais devoir travailler.`, 'Tu as appris quelque chose. C\'est agaçant.', 'Une fois, c\'est de la chance. Reviens demain.'],
  gagne: ['Je note tout. On se reverra.', 'Profites-en, je me réentraîne lundi.', 'D\'accord. Celle-là est à toi.', 'Tu n\'étais pas censé savoir ça.'],
  perdu: ['Comme prévu.', 'Même heure demain ?', 'Relis la partie. Moi, je la connais déjà.', 'Garde la partie, elle me servira d\'exemple.'],
  bilanOk: ['Toutes. Il va falloir que je te relise.', 'Rien à dire. Et je déteste ça.'],
  bilanKo: ['Je te connais mieux que toi. On y travaille ?', 'Aucune. Je t\'envoie la facture.'],
  bilanMix: ['Partagé. Je garde mes pièges, tu gardes tes excuses.', 'Tu progresses. Lentement. Je surveille.'],
};
/** La réplique du moment : on avance dans la liste (`n` : combien de fois il a déjà parlé), en sautant ce qui ne serait pas vrai. */
export function pique(o: Occasion, f: Facts = {}, n = 0): string { const L = SAY[o].map(x => (typeof x === 'string' ? x : f.coup ? x(f) : null)).filter((x): x is string => !!x); return L[((n % L.length) + L.length) % L.length] ?? ''; }
export const OCCASIONS = Object.keys(SAY) as Occasion[];
