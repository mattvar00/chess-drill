# DESIGN — chess-drill

À relire avant chaque modification de l'app. Une demande qui contredit ce document se discute avant de coder, pas après.

## But

Apprendre mes ouvertures, et à travers elles arrêter de perdre les points que je perds après l'ouverture.
L'ouverture est la porte d'entrée de tout.

Les ouvertures de l'app sont celles qu'on me joue vraiment.

## Critère

Je joue un coup moins de 10 secondes après avoir ouvert l'app.

## Structure

Chaque ouverture a trois parties, dans cet ordre :

1. **Ses lignes** — méthode Chessreps.
2. **Ses menaces typiques** — les positions de milieu de partie tirées de mes parties dans cette ouverture où j'ai raté une menace, à rejouer en cycles (méthode Woodpecker).
3. **Une position gagnante à convertir** — une de mes positions gagnantes dans cette ouverture, contre Maia à mon niveau. Le but n'est pas de trouver un plan : c'est de ne rien laisser en prise jusqu'au gain.

« Pour toi » propose simplement la suite dans l'ouverture du moment.

La page Ouvertures liste les ouvertures qu'on me joue, triées par fréquence, avec mon score et où j'en suis au coup 10.
Une ouverture douteuse s'apprend par sa réfutation, pour la punir plus fort.

## Méthode pour les lignes (Chessreps)

- Je joue moi-même depuis le coup 1.
- Le coach explique chaque coup la première fois.
- Un seul arbre par ouverture.

## Principes

- **Peu de notions, peu de texte.** Une bulle, jamais « 1/2 ». Noms officiels des variantes. Pas de codification, pas de pastilles, pas de notion de « sortie du cours ».
- **Liberté.** Enchaîner sans « reviens demain », revenir en arrière, explorer partout, retourner l'échiquier.
- **Style.** Structure pro et sobre, la vie dans les détails. Les données à un geste. Mobile d'abord.

## Règles de travail

- **Une entrée, une sortie.** Tout ajout dit ce qu'il remplace.
- **Écran par écran.** On améliore ce qui existe, jamais de zéro.
- **Avant / après sur mes vrais écrans** avant de mettre en ligne.
- **Une semaine.** On laisse vivre un changement une semaine avant de le juger.

## Soustraction réversible

- Woodpecker et « rejouer une faute » vivent ensemble dans l'onglet Fautes.
- Le secondaire passe dans Réglages, section « Fonctions optionnelles » : 4 à 5 interrupteurs au plus, éteints par défaut (carte joueur / radar, bilan détaillé de Progrès, Finales si je le décide).
- Arena est remplacée par la conversion contre Maia ; la brique Maia reste.
- Le code mort se supprime (chemin pion → dame).
