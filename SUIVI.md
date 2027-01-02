# Suivi de l'app

Le suivi des idées du Némésis est à part, dans `nemesis/SUIVI.md`.

## 1er janvier 2027 : « Début » et « Suite »

- Fait : l'étiquette dans la liste des ouvertures, le bouton « Revoir le début », les deux icônes. Aucun nouvel écran.
- Némésis, simplifié le soir même à la demande de Matthieu : deux étiquettes, « Ciblé » (deux parties) et « Au hasard » (une partie).
- Étiquettes précisées ensuite (conseil de quatre regards) : « Ciblé » dit sur quoi, « Début » ou « Suite » ; « Au hasard » reste seul. Le réflexe croisé se lit au résultat. Essayé : une partie jouée jusqu'au résultat.
- La partie au hasard part d'un endroit nouveau : le chemin par où je quitte d'habitude le cours, puis dix coups du Némésis.
- Aujourd'hui, une seule étiquette sort : Gambit Dame accepté, « Début à revoir ». Aucune « Suite » n'est prouvée.
- Page d'une ouverture : trois comptes sous l'échiquier (lignes principales apprises, bons coups du cours, parties tenues ensuite).
- Calcul : `app/src/core/etape.ts`, tests dans `app/tests/etape.test.ts`.

## 1er janvier 2027, au soir : la page du Némésis, tout sur une page

- Choisi par Matthieu sur image : une partie ciblée prête (« Changer » ou « Jouer »), « Au hasard », et la liste « Choisir une ouverture ». Une partie à la fois.
- Pourquoi c'étaient toujours les mêmes : la seule ouverture « à revoir » passait d'office, et une partie quittée ne comptait pas. Maintenant une file (ciblé) et un sac (hasard), `app/src/core/tour.ts`, tests dans `app/tests/tour.test.ts`.
- Le choix des parties est sorti de `bot.ts` : `app/src/app/choisir.ts`. L'écran du résultat est parti, ses chiffres sont dans la relecture.
- Essayé : une partie entière dans chaque mode, jusqu'à la suivante.
- Le tour est gardé sur le téléphone, pas sur le serveur.

## 1er janvier 2027 : des explications prouvées

- Fait, pas en ligne : `app/src/core/verifie.ts` essaie au moteur chaque phrase de l'explication d'une erreur contre le Némésis, et répond à « et si je reprends ? ». Mes textes écrits d'avance (pièges, coach) passent toujours en premier.
- Premier cas : mon fou en e7 (test dans `app/tests/verifie.test.ts`).
- Mesure : `app/scripts/explications.ts` écrit les textes avant et après, `nemesis/coach/juge.py` les juge. 80 erreurs neuves : 30 textes avec une phrase fausse avant, 4 après ; reprise évidente qui échoue : expliquée 9 fois sur 20 avant, 23 sur 23 après. Le juge lit les phrases connues, il ne note pas la clarté, et c'est aussi Stockfish. Les 60 positions scellées n'ont pas servi.
- Limite : 22 textes sur 80 ne donnent que la mesure (« Ta position baisse »), faute de raison sûre (9 avant). C'est le prochain morceau : dire ce qui change dans la position.
- Toutes les bulles ont la même forme, dans l'esprit de Chessigma : sceau, coup, verdict, une phrase courte (`app/src/ui/notation.ts`, `app/src/ui/faute.ts`, tests dans `app/tests/faute.test.ts`). Mise en ligne acceptée par Matthieu le 2 janvier 2027, contrôle des six tailles sans défaut. Ensuite, chantier à part : flèches de menace et de prise, animations, icônes du coach (notes : dossier coach du projet, `chessigma.md`).
- `verif.py` lance maintenant Stockfish sur les preuves, et `livrer.py` refuse un texte sans verdict.

## 2 janvier 2027 : des flèches pour la prise, l'attaque et la menace

- En ligne avec l'accord de Matthieu : flèches sous les pièces dans les parties contre le Némésis (erreur, « Montre-moi », relecture). Style et couleurs choisis par lui sur image ; le dégradé est refusé, la couleur est pleine.
- `app/src/core/idee.ts` lit la phrase et la vérifie sur l'échiquier, tests dans `app/tests/idee.test.ts`. `app/src/ui/fleche.ts` dessine.
- Essayé : six parties jouées toutes seules dans la vraie app, jusqu'à la relecture. Relu par un deuxième agent : flèches en trop sur les phrases vagues, corrigées.
- Corrigé au passage : « Revenir » pendant que le moteur réfléchit à mon idée laissait son verdict arriver après coup.
- Ensuite : l'icône du coach.

## 2 janvier 2027 : dire pourquoi, même quand rien n'est pris

- Mise en ligne acceptée par Matthieu le 2 janvier 2027, contrôle des six tailles sans défaut. `app/src/core/change.ts` remplace « ta position baisse » par une raison prouvée, et remonte au coup d'avant quand il coûtait déjà. Tests dans `app/tests/change.test.ts` (vraies erreurs, réponses de Stockfish enregistrées).
- Mesure finale, 68 erreurs jamais vues (coups de ses adversaires, le banc scellé n'a pas servi) : 26 textes sans raison avant, 20 après, aucune nouvelle phrase fausse trouvée par le juge sur la version finale (une première mesure sur les mêmes a fait retirer deux sortes de phrases trop fragiles). Gain modeste : le reste se tait, faute de preuve.
- Une version plus bavarde descendait à 17 sur 100 : un deuxième relecteur a trouvé 5 phrases mauvaises sur 22, surtout des coups d'avant accusés à tort. Retirées.
- Le juge (`nemesis/coach/juge.py`) contrôle aussi ces phrases. Sur ces 68 erreurs, 7 textes gardent une phrase fausse d'avant ce chantier, surtout « tu perds un pion ».
- Prix : 4 secondes de plus au pire pour la raison, 2 pour le coup d'avant, souvent moins d'une. Pas mesuré sur son téléphone.

## 2 janvier 2027 : mieux enseigner, une règle à retenir

- Pas en ligne, sur la branche. Relecture de 68 erreurs comme un professeur : 48 disent pourquoi, mais 43 règles sur 68 ne servaient qu'ici (« regarde s'il peut répondre Qa5 ») et ne se lisaient qu'à la fin de la partie.
- `rule()` (`app/src/core/relecture.ts`) donne maintenant une question qui sert ailleurs, tirée de la cause prouvée, sinon rien. Elle se lit dans la bulle de l'erreur, à la place de la pique (gardé par Matthieu). 38 erreurs sur 68 en ont une (19 avant) ; 29 sur 72 sur des erreurs neuves.
- Un deuxième agent a relu 90 règles : 73 bonnes, 10 douteuses, 7 mauvaises. Les familles fautives ont été restreintes ensuite, sans nouvelle relecture.
- Un pion ou une qualité perdus, et tout gain raté, se recomptent par une deuxième suite du moteur (`again`, `app/src/core/verifie.ts`). 72 erreurs jamais vues : 9 textes avec une phrase fausse avant, 5 après ; sans raison, 20 avant, 18 après. But de 2 % pas atteint. Prix : 2 à 3 essais de plus en général.
- Un endroit, une seule voix (accord de Matthieu) : pendant la partie, « Conseil » est dit par le Némésis, plus par le coach.
- Reste : sa note sur 20 explications (clair, utile).

## Ensuite

1. Laisser vivre une semaine, puis juger.
2. Les 4 réflexes : fait, dans les trois parties (voir `nemesis/SUIVI.md`).
3. Regarder à 100 rapides de plus si l'étiquette du Gambit Dame accepté part.
