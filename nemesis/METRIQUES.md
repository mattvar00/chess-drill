# Métriques du Némésis

Écrit le 1er janvier 2027, avant tout changement dans l'app. Une mesure ne change plus une fois le travail commencé.

Données : mes 488 rapides de 10 minutes, du 30 novembre 2026 au 1er janvier 2027 (branche `donnees`).
Chances : de 0 à 100, Stockfish 16, profondeur 16, comme l'analyse de la nuit.

## 1. Portée

**Question.** Combien d'idées travaillées je croise par partie ?

**Calcul.** Une idée est croisée quand je fais son erreur, ou quand je l'évite alors que ma copie figée du 31 décembre la jouait au moins 1 fois sur 5. Une idée compte une fois par partie. On divise par le nombre de parties.

**Départ.** Les 60 pièges d'aujourd'hui : 22 rencontres en 488 parties, soit 0,05 par partie.
Les 4 idées gardées : 56 erreurs confirmées, soit 0,11 par partie. C'est un minimum : les fois où j'évite l'erreur ne sont pas encore comptées.

Les 3 plans gardés : 19 occasions ratées dans 16 parties, soit 0,04 par partie. Même réserve.

**But.** À fixer quand les idées évitées seront comptées aussi.

## 2. Vérité

**Question.** La raison donnée est-elle la bonne ?

**Calcul.** 40 explications, tirées au sort, sur des positions nouvelles. Un autre agent les note sans savoir qui les a écrites, mélangées à celles des règles actuelles. Il teste chaque raison au moteur. « Bonne » veut dire : si on enlève la cause citée, au moins la moitié de la perte disparaît.

**But.** 36 sur 40. À 36, la vraie valeur est entre 77 et 96 sur 100.

**Interdit.** Le banc scellé (`nemesis/coach/banc/scelle.json`) n'est pas utilisé ici.

## 3. Transfert

**Question.** Est-ce que je réussis mieux sur des positions jamais vues ?

**Calcul.** Un tirage au sort partage les idées : travaillées, ou en attente. Avant de commencer, un test sur les deux groupes. Puis 7 jours au moins après le dernier exercice, un autre test, sur des positions nouvelles. Seul le premier essai compte, sans indice. On compare les progrès des deux groupes, pas seulement le score final : les idées n'ont pas toutes la même difficulté.

**But.** +20 points pour les idées travaillées.

**Taille.** 60 positions par groupe au moins. Avec 30, le hasard seul donne +20 dans 7 tests sur 100 ; avec 60, dans 2 sur 100. Avec 4 idées, soit 2 contre 2, une idée facile peut fausser le résultat : on lit aussi idée par idée.

## 4. Effet

**Question.** Est-ce que je perds moins dans mes vraies parties ?

**Calcul.** Points de chances perdus par coup, du 11e au 25e, dans mes rapides de 10 minutes. Moyenne sur tous les coups ; un coup qui ne perd rien compte 0.

**Départ.** 4,60 pour moi (6 545 coups), 4,29 pour mes adversaires (6 536 coups).

**But.** 3,9. Lu deux fois seulement : à 100, puis à 200 parties nouvelles.

**Marge.** ± 0,47 à 100 parties, ± 0,34 à 200. Une baisse de 0,7 se voit donc dès 100 parties. Une baisse de 0,3 ne se voit pas.

**À lire à côté.** Le chiffre de mes adversaires dans les mêmes parties. S'il baisse autant que le mien, ce n'est pas le Némésis.

**Limite connue.** Du 11e au 25e coup, les 56 erreurs confirmées coûtent environ 1,8 point par partie. Passer de 4,6 à 3,9 en demande environ 9,4. Ces 4 idées, seules, ne suffisent donc pas.

**Poids des plans (ajouté après la recherche).** Les 3 plans gardés coûtent environ 0,35 point par partie, soit cinq fois moins que les 4 réflexes. Du 11e au 25e coup je perds 61,7 points par partie : 70 % viennent de coups qui coûtent 8 points ou plus, 18 % de coups sous 5 points. La plus grosse fuite reste donc la grosse erreur, pas le plan raté.
