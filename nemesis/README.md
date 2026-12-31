# Mon Némésis

Une copie de ma façon de jouer aux échecs, et les pièges qu'un adversaire en tire. L'app l'affiche sous « Ton Némésis ».

| Étape | Fichier | Ce qu'elle fait |
|---|---|---|
| 1 | `parties.py` | Mes parties Chess.com (rapides, blitz) : chacun de mes coups devient un exemple. |
| 2 | `entrainer.py` | Affine Maia-3 (5 M de paramètres) dessus, un seul passage. S'arrête si la copie ne me devine pas mieux que Maia sur mes 60 dernières parties. |
| 3 | `pieges.py` | Explore l'arbre des ouvertures : à mes tours, ma copie dit ce que je joue ; aux siens, on garde les bons coups qu'on me joue vraiment. Un piège, c'est un coup probable de ma part qui coûte 8 % de chances ou plus. |
| 4 | `livrer.py` | Prépare ce que l'app télécharge : `moi-AAAAMMJJ.bin` (les écarts avec Maia, sur 4 bits, 2 Mo au lieu de 22) et `nemesis.json` (les pièges, et ceux que j'ai corrigés). |

`ox.py` rejoue le graphe ONNX de Maia-3 en torch avec des poids entraînables. Le modèle affiné garde le même graphe, et l'app le reconstruit en ajoutant les écarts au fichier qu'elle a déjà (`patchModel`, dans `app/src/core/nemesis.ts`).

Tout tourne chaque lundi sur GitHub (`.github/workflows/nemesis.yml`), et le résultat part sur la branche `nemesis`, lue par l'app via `/api/nemesis`.

## Mesures (31 décembre 2026)

Entraîné sur 1 167 parties, jugé sur les 160 suivantes, 5 399 de mes coups dont 566 erreurs (10 points de chances ou plus).

| Coup exact deviné | Maia-3 | affiné sur mes adversaires | affiné sur moi |
|---|---|---|---|
| tous mes coups | 58,0 % | 56,4 % | 62,3 % |
| avant le 12e coup | 59,7 % | 58,2 % | 71,4 % |
| mes erreurs | 27,2 % | 27,0 % | 33,7 % |
| mes erreurs avant le 12e coup | 18,0 % | 17,2 % | 32,0 % |

Ce qu'il ne fait pas mieux : dire à l'avance quelles positions sont dangereuses pour moi (AUC 0,839 contre 0,838 pour Maia-3).

Maia-3 vient du CSSLab de Toronto (dépôt CSSLab/maia3). Les sources ne donnent pas toutes la même licence (AGPL-3.0 ou Apache-2.0) : le code et le modèle dérivé restent donc publics ici.
