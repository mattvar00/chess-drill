# Suivi

## 1er janvier 2027 : mesures et idées (en attente de l'accord de Matthieu)

- Rien n'est changé dans l'app.
- `METRIQUES.md` : les 4 mesures et leurs points de départ.
- Export : les parties contre le Némésis ne sont pas envoyées au serveur. `app/src/app/api.ts` (fonction `sync`) n'envoie ni `state.bot` ni `state.nem`. Elles restent sur le téléphone, 120 au plus, et la suite des coups n'est pas gardée. À corriger avant de mesurer le transfert.
- Idées : 5 candidates, 4 gardées après réfutation (pièce qui garde, fou attaqué par un cavalier, dame à portée d'un cavalier, pion central pris). Rejetée : la poussée centrale qui chasse.
- `cas.json` : les 124 cas de départ. `verdict.json` : l'avis du second agent, cas par cas. `scripts/` : ce qui a tout calculé.
- Limite : la recherche ne voit que les coups qui coûtent 8 points ou plus. Elle ne trouve pas les plans longs.

## 1er janvier 2027 : les plans (en attente de l'accord de Matthieu)

Pour le Némésis. Tous les coups du 8e au 25e, moi et adversaires : 14 079 positions, 481 parties. On garde les positions où une seule sorte de coup tient la valeur, on refait le calcul plus profond, puis un second agent essaie de réfuter, en deux tours.

Gardés :

1. **Pousser le pion central avant qu'il te bloque.** 9 cas, 7 parties. Coup trouvé 29 % du temps, adversaires 55 %.
2. **Chasser sa pièce avec ton pion a ou b, sur une case sûre.** 6 cas, 5 parties. 29 %, adversaires 62 %.
3. **Sauter au centre avec le cavalier en attaquant sa dame ou un fou.** 4 cas, 4 parties, le minimum. 45 %, adversaires 53 %.

Écartés : le cavalier qui recule (surtout des replis forcés), la tour vers le centre (je la trouve aussi bien que les adversaires), l'échange des dames (raison non confirmée au moteur, 3 cas sur 12).

Limites :
- 3 plans et pas 4 : les autres ne tiennent pas.
- Aucun n'est prouvé comme une faiblesse propre à moi : 31 sortes de coups testées, et les règles ont été affinées après avoir vu les cas.
- Ces règles disent quand regarder, pas quand jouer : le coup n'est bon qu'une fois sur trois ou quatre quand il est possible.

Ouvertures (488 rapides) : en moyenne 27 points perdus dans les 8 coups qui suivent la théorie.
- Gambit dame accepté (21 parties) : 45 ± 10. Dans 13 parties je sors le premier, par une faute. Albin et Chigorin (8 parties) : 48 ± 18.
- Est-indienne (28) : 28 ± 6, dans la moyenne. Rossolimo (13) : 25 ± 9. Hollandaise (11) : 24 ± 8, je sors le premier 10 fois sur 11, sans dégât visible.

Fichiers : `idees/plans-verdict.json` (avis cas par cas), `idees/plans-exemples.json`, `idees/scripts/`.

## Ensuite, si Matthieu est d'accord

1. Envoyer les parties contre le Némésis au serveur.
2. Choisir ce que le Némésis travaille : les 4 réflexes, les 3 plans, le gambit dame accepté.
