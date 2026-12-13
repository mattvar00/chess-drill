# Contrôle d'écran avant mise en ligne

Ce dossier vérifie l'app comme on la voit : dans un vrai navigateur, avec les vraies parties, à la taille de vrais appareils.
Il existe parce qu'un texte coupé est parti en ligne le 13 décembre 2026 : les essais se faisaient à une seule taille (390 × 844) et avec des textes courts.

## Ce qui est contrôlé

Six tailles d'écran, dont 360 × 720 (un Android courant avec la barre du navigateur visible), une tablette et un ordinateur.
Sur chacune, tous les écrans et leurs états : la leçon coup par coup sur les lignes aux textes les plus longs, la mémoire (une faute, l'indice, la réponse, le bilan),
« Voir la ligne », l'explorateur ouvert et refermé, la liste et les pages d'ouverture, l'accueil carte par carte, les Fautes (question, indice, solution, explication),
les Finales, l'Arena, les parties, la progression, les réglages.

À chaque état, `checks.cjs` cherche :
- un texte coupé par son cadre (en haut, en bas, sur le côté) sans qu'on puisse défiler jusqu'à lui ;
- un texte caché sous la barre du haut ;
- un texte tronqué par des points de suspension ;
- une page qui déborde en largeur ;
- un échiquier qui sort de l'écran, un bouton hors écran, trop petit, ou vide ;
- une erreur JavaScript.

## Le lancer

```
npm run build:fast
npx wrangler dev --local --port 8787 &
npm run qa            # toutes les tailles, environ 15 minutes
npm run qa -- 1       # une seule taille (rang dans la liste de checks.cjs)
```

Le contrôle n'affiche que les défauts et sort en erreur s'il en reste : on ne met pas en ligne avec un défaut.
Les données viennent de la branche `donnees` (copie locale dans `.donnees.json`, non versionnée) ; rien n'est écrit en ligne.

## Quand on ajoute un écran ou un état

L'ajouter dans `matrix.cjs`. Un écran qui n'y est pas n'est pas contrôlé.
