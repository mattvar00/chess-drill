# Le coach

Un agent explique mes erreurs. Sur 24 erreurs, noté à l'aveugle le 31 décembre 2026 : les règles de l'app donnent la vraie raison 7 fois, un petit modèle avec une fiche de faits 7 fois, un agent qui teste au moteur 24 fois.

1. **Choisir** les erreurs (les plus chères, à ma portée, au plus quatre bons coups).
2. **Écrire** : un agent suit `CONSIGNE.md`. Une hypothèse, un essai qui pourrait la contredire (`outil.py`), deux phrases, et les suites qui les prouvent.
3. **Contrôler** : `verif.py` refuse un coup, une pièce ou une case absents des preuves, un texte trop long, une formule creuse.
4. **Contredire** : un autre agent, qui ne voit pas les preuves, essaie de réfuter chaque texte (« garder », « corriger », « rejeter »).
5. **Livrer** : `livrer.py` met dans `app/src/data/coach.json` ce qui a passé les deux. Le reste garde l'explication des règles.

Premier lot : 60 erreurs, 48 gardées telles quelles, 12 corrigées par le contradicteur.
