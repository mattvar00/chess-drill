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

## Ensuite

1. Laisser vivre une semaine, puis juger.
2. Les 4 réflexes : fait, dans les trois parties (voir `nemesis/SUIVI.md`).
3. Regarder à 100 rapides de plus si l'étiquette du Gambit Dame accepté part.
