# Le coach

Un agent explique mes erreurs. Sur 24 erreurs, noté à l'aveugle le 31 décembre 2026 : les règles de l'app donnent la vraie raison 7 fois, un petit modèle avec une fiche de faits 7 fois, un agent qui teste au moteur 24 fois.

1. **Choisir** les erreurs (les plus chères, à ma portée, au plus quatre bons coups).
2. **Écrire** : un agent suit `CONSIGNE.md`. Une hypothèse, un essai qui pourrait la contredire (`outil.py`), deux phrases, et les suites qui les prouvent.
3. **Contrôler** : `verif.py` refuse un coup, une pièce ou une case absents des preuves, un texte trop long, une formule creuse.
4. **Contredire** : un autre agent, qui ne voit pas les preuves, essaie de réfuter chaque texte (« garder », « corriger », « rejeter »).
5. **Livrer** : `livrer.py` met dans `app/src/data/coach.json` ce qui a passé les deux. Le reste garde l'explication des règles.

Premier lot : 60 erreurs, 48 gardées telles quelles, 12 corrigées par le contradicteur.

## Le labo et le banc (1er janvier 2027)

- `labo.py` : les outils de l'agent, version 2. Il ajoute à `outil.py` les coups que mon niveau et ma copie joueraient (`humains`), ce que l'adversaire menace (`menace`), et une pièce qu'on retire pour voir si elle compte (`sans`). `TRACE=fichier` garde chaque essai : ce sont les exemples qu'il faudra pour entraîner notre propre modèle.
- `banc/travail.json` (140 erreurs) et `banc/scelle.json` (60, aucune partie en commun). Pour chacune : les coups qu'un humain jouerait, et ceux qui tiennent, jugés par Stockfish. Le scellé ne sert qu'à noter une version finie.
- **Essayé, ne marche pas.** Noter un texte à ce qu'un modèle sait trier après l'avoir lu : 60 erreurs, sans texte 0,68, règles 0,70, coach 0,73, écart dans le bruit ; avec un petit modèle, rien du tout. Ne pas s'en servir comme récompense.
- **Piège.** « La même réponse contre le bon coup échoue » est toujours vrai : le bon coup résiste à toutes les réponses. Ce n'est pas une preuve.
