# Écrire la fin des lignes (pourquoi, plan) d'un cours d'ouvertures d'échecs

Lecteur : Matthieu, 1900 Chess.com. Il apprend ses ouvertures sur son téléphone. À la fin de chaque ligne, un coach lui dit **pourquoi** sa position est bonne (ou tenable) et **quel est son plan**. Il veut peu de texte, lu d'un coup d'œil sur un petit écran. Il se plaint quand c'est vague (« avantage net », « tes pièces sont actives »).

Dossier : `/home/claude/work/plans/`. N'écris QUE les fichiers `<X>.txt` de tes cours (X = identifiant du cours). Ne touche à rien d'autre, ni au dépôt chess-drill, ni aux scripts.

## Matière
`python3 lire.py X` affiche, idée par idée, chaque ligne : identifiant, fréquence dans l'ouverture, rôle (m principale, p il se trompe, s autre coup ; * rare), titre, ancien bilan, tous les coups, puis les deux meilleures réponses de Stockfish à la fin avec leur suite. Le chiffre est l'évaluation **de son côté à lui** (le lecteur), en centièmes de pion. Le lecteur a les Noirs pour A*, B*, F* ; les Blancs pour C*, D*, E*.
Exemples terminés, à lire d'abord pour le ton et la longueur : `C3.txt` et `C1.txt` (les 40 premières lignes de chacun suffisent).

## Format, une ligne de texte par ligne du cours
`id|pourquoi|plan|coups`
- **pourquoi** : UNE phrase si possible, 95 caractères au plus. Un fait concret de LA position : pion de plus, pion faible et sa case, pièce enfermée et par quoi, case forte, roi au centre, colonne, temps d'avance. Si c'est égal, commence par « Égalité. »
- **plan** : 1 ou 2 phrases courtes, 100 caractères au plus. Ce qu'il joue dans les 2 ou 3 prochains coups et dans quel but. S'il y a une réponse adverse à connaître : « S'il joue …c5, prends en d5. »
- **coups** : 1 à 3 coups du plan, en notation SAN **anglaise** (N, B, R, Q, K, O-O), séparés par des espaces, dans l'ordre. Ils sont dessinés en flèches. Chacun doit être légal à la fin de la ligne si l'adversaire passait son tour (y compris après les coups précédents du plan). Le premier doit être bon contre la meilleure réponse adverse : appuie-toi sur les variantes de Stockfish affichées. Vide seulement en cas de mat.
- Une fin par ligne listée par lire.py, rares comprises.

## Règles d'écriture
- Français simple, tutoiement, « il » pour l'adversaire. Coups en notation anglaise, avec « … » devant un coup noir dans le texte (« …c5 »), rien devant un coup blanc.
- Interdits : le point médian « · », les tirets longs, les mots creux (net, solide, harmonieux, prometteur), les superlatifs, « gagnant » s'il n'y a pas +2.
- Chaque affirmation doit être VRAIE sur l'échiquier final. Vérifie avec python-chess en cas de doute (qui défend quoi, colonne vraiment ouverte, pion vraiment isolé, pièce vraiment enfermée). C'est le critère n° 1 : mieux vaut une phrase modeste et exacte.
- Deux lignes voisines qui finissent sur la même structure peuvent dire presque la même chose.

## Prolonger les lignes fréquentes trop courtes
Dans tes cours, choisis les lignes non rares, de fréquence ≥ 3 %, qui s'arrêtent avant ton 9e coup alors que la position ne s'explique pas encore. Prolonge-les de 1 à 3 de ses coups (jusqu'à 10 lignes en tout pour ton lot), sur la réponse la plus naturelle ou la meilleure de l'adversaire :
`+id|réponse coup{explication} réponse coup{explication}`
(SAN sans numéro ; chaque coup DU LECTEUR porte son explication entre accolades, 90 caractères au plus, qui dit le pourquoi du coup ; la suite commence par le coup de l'adversaire et finit par un coup du lecteur). Place les lignes `+` en tête du fichier. La fin (`id|…`) décrit alors la nouvelle position finale.
Pour savoir ce qu'on joue vraiment à son niveau : WebFetch de `https://chess-drill.mattvar36.workers.dev/api/explorer?play=<coups uci séparés par des virgules>` avec la demande « List total and each move with its count ». **Trois appels au plus** pour tout ton lot, sur tes positions les plus fréquentes.
Le meilleur coup du lecteur se vérifie avec `/usr/games/stockfish` par python-chess (`chess.engine`, limit time=3, UN seul moteur à la fois, Threads 1).

## Ligne nouvelle (seulement si ta mission en demande)
`*idNouveau|idMère@n|titre|intro|réponse coup{explication} …` : reprend les n premiers demi-coups de la mère, puis la suite. Titre court (48 caractères) qui nomme SON coup et ta réponse ; intro (110 caractères) qui dit l'idée. Va jusqu'à ton 8e ou 9e coup. Il faut aussi sa fin `idNouveau|…`.

## Contrôle
`python3 poser.py format X` doit afficher `format ok` et `sans fin []`. N'utilise jamais les modes `verif` et `poser`.

## Réponse finale
En 5 lignes au plus : cours faits, lignes prolongées et pourquoi, lignes dont tu doutes (id et raison).
