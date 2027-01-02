# DESIGN — chess-drill

À relire avant chaque modification de l'app. Une demande qui contredit ce document se discute avant de coder, pas après.

## But

Apprendre mes ouvertures, et à travers elles arrêter de perdre les points que je perds après l'ouverture.
L'ouverture est la porte d'entrée de tout.

Les ouvertures de l'app sont celles qu'on me joue vraiment.

Quatre choses, pas une de plus : **apprendre mes ouvertures** (le cœur), **revivre mes parties**, **jouer des coups à mon niveau**, **me connaître et progresser** vers 2000. Un effet ou un ajout qui n'en sert aucune n'entre pas.

## Critère

Je joue un coup moins de 10 secondes après avoir ouvert l'app.

## Structure

**Voir, jouer, mesurer.** Chaque onglet commence par une chose à voir ou à jouer, tirée de mes parties. Les listes, les lignes et les chiffres viennent après.

- **Parties**, revoir : le film de ma dernière partie, la journée, mes défaites.
- **Entraînement**, jouer : quatre modes, toujours à la même place, chacun avec son dessin, un mot, une phrase et ce qui m'attend. **Némésis** (il joue sur mes points faibles), **Erreurs** (le coup que j'ai raté), **Leçons** (ce que je refais souvent), **Finales**. Un seul bouton jaune : le mode conseillé.
- **Ouvertures**, apprendre : une seule liste, avec ce que chacune me rapporte (gagnées, perdues, Elo). Toucher « Elo » met les plus coûteuses en haut. Une ouverture n'est listée nulle part ailleurs, sauf ses leçons et la liste « Choisir une ouverture » du Némésis (1er janvier 2027) : là, toucher joue ; ici, toucher apprend. **Début, suite** (1er janvier 2027) : là où mes parties prouvent qu'une ouverture me coûte plus que les autres, « Début à revoir » ou « Suite à revoir » remplace « 3 lignes apprises sur 6 ».
- **Progrès**, mesurer : mon Elo, ma place parmi 100 joueurs de mon Elo, l'effet de l'entraînement. Des chiffres, rien à lancer.

**Erreurs** ne prévient plus : parmi les cinq du moment, deux positions sont tranquilles (`nemesis/calmes.py`), et la question est la même pour toutes, « Un piège, ou rien ? ». Mesuré le 31 décembre 2026 sur 469 parties de 10 minutes : l'erreur qui coûte une partie est jouée en 9 secondes, deux fois sur trois sur un coup calme. Remplace « Dans la partie, tu as joué… Trouve mieux » dans les cinq du moment ; ni mode, ni bouton, ni réglage de plus. Rejouer les erreurs d'une journée reste direct.

La page d'une ouverture : **l'échiquier est le menu.** Il s'ouvre sur la position où elle se sépare ; dessous, la liste de ce que mes adversaires y ont joué contre moi, le plus fréquent d'abord. Je touche un coup ou je le joue, l'échiquier y va, ma réponse suit, « Apprendre » suit aussi. **Rien n'est dessiné sur l'échiquier** : ni flèche, ni pièce fantôme, ni chiffre. Dessous : mes parties dans cette ouverture (positions à rejouer, liste, toutes les lignes). Remplace le film du dérapage, le chiffre à la sortie et la grille de courbes en tête de page.

Quatre onglets, un verbe chacun (31 décembre 2026, après un audit : quatre entraînements étaient éparpillés dans trois onglets, « Répertoire » voulait dire trois choses, les finales n'avaient qu'un lien, à trois appuis). Revient sur « s'exercer n'est pas un endroit » : c'en est un.
Un seul choix en haut d'un écran avant le contenu. Ce qui est secondaire est une ligne, pas une barre de plus.
L'accueil tient en quatre blocs : le film d'une partie, la journée, « 4 défaites » avec « Rejouer tes erreurs », et, s'il y a lieu, « Leçons du jour ».

## La boucle

Voir, jouer, retrouver. Un seul écran d'exercice pour toute l'app.

- **Voir** : le film s'arrête sur le coup qui a compté, puis rembobine.
- **Jouer** : l'échiquier du film devient jouable. Je cherche mieux, ou je demande le coup. Pas d'autre écran, pas de bouton « rejouer ».
- **Retrouver** : ce que j'ai raté revient, puis la même idée dans une autre de mes parties.
- Une séance, c'est cinq positions. Deux questions : « À toi de jouer » (mieux que mon coup), « À lui de jouer » (son coup calme, juste après ma gaffe). Elles alternent.
- **À ma portée.** Maia dit à quel point un coup se trouve à chaque Elo. L'app ne propose que ce que mon niveau trouve souvent, ou mon prochain palier. Mesuré en décembre 2026 sur 786 fautes en rapide : 434 valent le coup, le reste est mis de côté et reviendra si je monte. Rien n'est effacé.
- Tout coup aussi bon que le meilleur est accepté, partout. S'il y en a cinq ou plus, la position n'est pas une question.
- **On sait pourquoi.** L'app ne pose que ce qu'elle sait expliquer en une phrase concrète : ce que perd mon coup, ce que gagne le bon, en pièces et pas en points. « Montre-moi » joue les deux suites sur l'échiquier.
- La question dit toujours ce qu'on cherche : « Dans la partie, tu as joué 26…Be4. Trouve mieux. » Un échiquier de film jouable a un cadre jaune.
- Pas de liste de fautes, pas de cycle, pas de compteur : c'est l'app qui choisit.
- Pourquoi : chez les joueurs avancés, revoir ses parties va avec plus de progrès par heure que les puzzles ou les parties (44 213 comptes Chess.com, Psychological Science, 2026 ; corrélation, pas preuve). Et une faute trop dure pour mon niveau ne m'apprend rien aujourd'hui (l'idée de l'équipe de Maia).

## Mes parties révisent pour moi

- Quand une de mes parties passe par une position du cours et que j'y joue le coup du cours, la position est révisée ce jour-là.
- Un autre coup, jugé moins bon par l'analyse, fait revenir la position. Aussi bon, il ne compte ni pour ni contre.
- Une ligne n'est « à revoir » que pour une position que je rencontre vraiment (l'arbre des positions fréquentes), jamais pour sa fin rarement jouée.
- L'accueil n'affiche pas de lignes à revoir. Ma dernière erreur de ligne en partie se lit sur la page de son ouverture.

## Le débrief

- L'app s'ouvre sur ma dernière journée de parties, analysée tout de suite sur le téléphone, sans attendre la nuit.
- Une partie = un seul moment : ma plus grosse erreur si je n'ai pas gagné, la sienne si j'ai gagné. On me l'explique, et le film me laisse chercher le bon coup.
- C'est l'accueil. Les autres journées sont à une flèche.
- Toucher une courbe ouvre les films de la journée : je fais défiler, chaque partie se joue quand elle arrive à l'écran.
- Il s'ouvre sur le film de ma dernière partie, joué tout seul dans sa carte, sans bouton, une seule fois par partie ; ensuite la carte reste sur la question, puis sur le bon coup une fois que j'ai répondu (la toucher l'ouvre en grand) : la partie défile, tout ralentit sur le coup qui a compté, puis on rembobine et c'est à moi. À la fin, un seul bouton jaune au plus : « Finis-la » si je gagnais. Les moments clés des autres parties s'ouvrent en touchant leur vignette.
- **Une journée longue, c'est un roi par partie.** Au-delà de huit parties, une grille dans l'ordre : roi debout et vert si je gagne, couché et rouge si je perds, ½ pour une nulle. Le titre dit ce qui s'est passé (la plus longue série, le plus haut, le plus bas), jamais pourquoi ; la série dont il parle est seule en pleine couleur. Toucher un roi joue son film au-dessus. Remplace la courbe d'Elo de la journée (essayée le 30 décembre 2026, pas aimée) et les 38 vignettes d'avant.
- **Sous les parties, deux cartes.** « 4 défaites » : une seule raison par partie (gagnante puis perdue, un seul coup, mal sortie de l'ouverture, plusieurs erreurs, petit à petit, au temps) ; toucher une raison ouvre les films de ces parties, et la revanche porte sur elles. « Tes ouvertures » : l'idée refaite ou réussie, puis mon Némésis, dans la même liste. Rien d'autre ne s'y ajoute sans qu'une ligne parte.
- Une partie se reconnaît à sa courbe de chances, un moment à sa scène rejouée (mon coup, sa réponse, le bon coup), une ouverture à son échiquier. On montre avant d'écrire.

La page Ouvertures liste les ouvertures qu'on me joue, triées par fréquence : l'échiquier, le nom, mes parties, et une barre qui se remplit de vert quand j'apprends. Ni légende, ni score, ni bouton. La même barre sert sur chaque variante.
Une ouverture douteuse s'apprend par sa réfutation, pour la punir plus fort.

## Mon Némésis

Demandé les 30 et 31 décembre 2026 : une session contre un bot, le résultat à la fin, « je jouerais quasi que ça » ; « j'aimerais qu'il me torpille, les lignes théoriques et complexes » ; puis « ça serait mon Némésis ». C'est l'entraînement principal des ouvertures.

- **Il sait où je me trompe.** Une copie de ma façon de jouer : Maia-3 affiné sur mes parties (dossier `nemesis/`). Mesuré sur 160 parties jamais vues, 566 erreurs : elle devine mon erreur exacte 34 fois sur 100, contre 27 pour Maia seul ; dans l'ouverture, 32 contre 18. Affinée sur mes adversaires, elle ne gagne rien. Elle ne sait pas mieux que Maia *quand* je vais craquer : elle sait *quel* coup je jouerai.
- **Il ne fait jamais de cadeau** (31 décembre 2026 : « il doit être très fort, il ne doit pas faire exprès de perdre »). Aucun de ses coups ne coûte 4 points de chances ou plus, ni dans ses pièges, ni dans la théorie : une ligne du cours où l'adversaire se trompe s'arrête avant. Hors de sa ligne, 2 points au plus, et chaque coup est revérifié sur le téléphone. Avant : un tiers de ses lignes et 32 pièges sur 60 passaient par un coup trop faible.
- **Je peux demander un conseil, il ne joue pas à ma place.** Le cavalier, sous l'échiquier : d'abord une phrase (ce qui est attaqué, ce qu'il menace, l'idée du cours), puis la pièce, puis le coup et sa raison. À partir de la pièce, le coup ne compte ni comme trouvé ni comme un piège évité, le Némésis le fait remarquer, et le résultat le dit. Une ouverture que je connais peu commence par son idée, trois parties au plus.
- **Un piège passe trois tests** : ses coups sont bons (Stockfish), on me les joue vraiment (mes parties, Maia), et c'est là que moi je me trompe. Jamais un mauvais coup pour me piéger, jamais une position que je ne verrai pas.
- **Une partie à la fois, et je vois que je peux choisir** (1er janvier 2027 : « on ne peut pas vraiment choisir, il n'y a pas vraiment de mode aléatoire, c'est toujours les mêmes en premier »). Tout sur une page : en haut, une partie ciblée déjà prête, « Jouer » ou « Changer » ; dessous, « Au hasard » ; puis la liste de mes ouvertures, Blancs ou Noirs, où toucher lance la partie. À la fin, « Partie suivante » dit laquelle. Remplace « trois parties, il choisit, rien à régler » et l'écran du résultat, dont les chiffres sont passés dans la relecture. Repris de Fitbod (une séance prête, qu'on peut échanger), de Duolingo (une étape suivante, et de quoi choisir), de Lichess (un mélange ou un thème). Trois onglets en haut de page : essayé en image, écarté, on ne voyait qu'un choix à la fois.
- **Chacune son tour** (`core/tour.ts`). Mesuré sur mes parties : avec l'ancien choix, le Gambit Dame accepté revenait 14 jours sur 14, et un piège quitté avant la fin revenait tous les jours. Ciblé est une file de huit : jouée, passée ou quittée dès mon premier coup, une ouverture retourne au bout. Au hasard est un sac : chaque ouverture en sort une fois avant qu'une autre ne revienne, et son nom reste caché pendant quatre coups, parce que la reconnaître fait partie du jeu.
- **Des étiquettes qui disent quoi** (1er janvier 2027 : « au hasard ou ciblé, indiqué en mode label », puis « précis, efficace »). **Ciblé** + **Début** : les coups du cours. **Ciblé** + **Suite** : les coups après. **Au hasard**, seul. Les mêmes sur la carte, en haut de la partie et dans sa relecture.
- **Une étiquette ne trahit pas le piège.** Jamais « Piège », ni « Réflexe » avant la partie : un réflexe ne vient que dans 13 parties sur 32, et le mot sert déjà dans Progrès. La relecture le nomme s'il a été croisé (« Le fou attaqué : évité »). Aucun chiffre sur la carte, la même voix pour toutes les parties, et « Ses pièges » reste plié en bas de page. Admis : « Suite » annonce une faiblesse après le cours, sans dire ni quoi ni où.
- **Il travaille mes idées, pas des positions** (1er janvier 2027 : « le Némésis doit travailler des IDÉES, pas des positions »). Ses 60 pièges n'étaient apparus que 22 fois dans mes 488 rapides. Quatre réflexes (la pièce qui gardait, le fou attaqué, la dame et le cavalier, le pion au centre), et trois plans qui pèsent moins, sont reconnus sur l'échiquier (`core/idees.ts`). Dès qu'il est hors de sa ligne, parmi ses bons coups, il préfère celui après lequel ma copie tombe dans une idée : la position est toujours nouvelle, et il ne fait toujours aucun cadeau. Simulé sur 32 parties : 25 idées croisées au lieu de 12.
- **Une idée, une phrase, toujours la même.** Quand je tombe dedans, la question à me poser remplace sa pique ; elle revient mot pour mot dans la relecture. Elle n'est dite que si le moteur confirme la cause : sans cette réponse, la moitié de la perte au moins disparaît. « À vérifier avant de jouer », sur sa page, liste les quatre, avec combien de fois je les ai évitées quand elles m'attendaient. Un plan n'y entre qu'une fois croisé.
- **Il devine avant que je joue**, et le dit après : « 4…Ng4. 8 fois en 18 parties. » À la fin, combien de mes coups il avait prévus. Un coup dit prévu l'était vraiment.
- **Il chambre, il n'explique pas.** Un pion noir, sourcils froncés ; il sourit quand je tombe, grimace quand je trouve. Il parle au début, quand je tombe dans un piège, quand je l'évite, à la fin (`core/piques.ts`). Les coups, les chiffres et les raisons viennent du calcul, jamais de sa voix.
- **L'explication vient quand j'en ai besoin.** Un coup qui coûte 8 % ou plus, relu plus profond avant de le contester, arrête la partie : ce qu'il coûte, pourquoi, « Montre-moi », et je reprends. Un coup difficile et trouvé se dit aussi. Le reste du temps, il se tait.
- **La partie se relit comme une leçon** (demandé le 31 décembre 2026 : « plus d'infos », « revenir en arrière plus facilement », « plus d'explications »). La partie en une phrase (« Deux fois la même erreur : …Bh5 »), puis chaque coup qui a compté : ce qui coince, avec sa punition jouée sur l'échiquier ; le bon coup et sa raison ; la règle à retenir. « Partie suivante » reste à un geste. Remplace la courbe (toujours plate, puisque je reprends mes erreurs) et la liste de verdicts.
- **Je reviens où je veux.** Tous les coups sous l'échiquier, une flèche de chaque côté, ou toucher un coup ; un bouton ramène à l'idée. Chaque coup dit ce qu'il fait, et ce que mon Némésis espérait que je joue. Rien de concret à dire : rien.
- **L'erreur se rejoue tout de suite** (31 décembre 2026). Après le conseil, « À toi » : le bon coup, puis deux coups à tenir, contre deux ou trois réponses différentes, celles qu'on joue à mon niveau et la meilleure. Trouver un coup une fois peut être de la mémoire ; le tenir contre trois réponses, c'est l'avoir compris. Une faute dit sa punition, une deuxième montre la flèche. « Passer » reste là (`app/rejoue.ts`).
- **Un coup trouvé dit pourquoi il était nécessaire** (31 décembre 2026 : « plus d'info sur pourquoi Dc2 »). Jamais seulement combien de joueurs le trouvent. On laisse un coup de plus à l'adversaire : s'il me coûte 14 % ou plus, c'est sa menace, fléchée en rouge avant que mon coup y réponde. Puis « le coup tentant » : celui que joue mon niveau, et sa punition sur l'échiquier.
- **La barre est dans la relecture, pas pendant la partie** : pendant, elle donnerait la réponse. Elle parle en pour cent, comme le reste de l'écran.
- **« Jouer d'ici »** sur n'importe quel coup de la partie relue, sans fin, contre lui ; « Arrêter » ramène au même coup.
- **« Prévu » doit servir.** Seul, ça n'apprend rien. Un coup que ma copie joue au moins une fois sur trois est un réflexe : il reviendra dans mes parties, donc le Némésis en fait un piège et m'y ramène. Un coup rare est un accident : on passe.
- **Les pièges connus sont expliqués à la main** (`src/data/pieges.json`) : trois phrases chacun, écrites à partir des suites du moteur, chaque coup cité vérifié. Un piège nouveau a les phrases des règles (`core/relecture.ts`), plus sèches mais jamais fausses.
- **« Ses pièges »** est la carte de mes points faibles : le coup que je joue à tort, son ouverture, combien de fois sur 10, ce qu'il coûte. Toucher une ligne la joue. Évité deux fois à deux jours différents, ou deux fois sans y retomber dans mes vraies parties, un piège passe dans « Pièges évités ».
- **La preuve est dans mes vraies parties, pas dans l'app** (31 décembre 2026). « Mauvais réflexes », dans Progrès : une copie figée de moi au 31 décembre dit chaque nuit où elle s'attendait à un mauvais réflexe dans mes nouvelles rapides, et on compte ceux que j'ai eus. Elle ne se réentraîne jamais, sinon elle attendrait mes progrès. Tant que le hasard suffit, l'app dit « trop tôt » et combien de parties il faut. Le mérite va au Némésis seulement si les ouvertures travaillées contre lui baissent plus que le reste. Une bonne nouvelle fausse : moins d'une fois sur vingt, en regardant tous les jours (`core/preuve.ts`, `nemesis/preuve.py`).
- **Il se réentraîne chaque lundi** sur mes nouvelles parties (`.github/workflows/nemesis.yml`). S'il ne me devine pas mieux que Maia, rien n'est publié.
- **Une punition se montre jusqu'au bout, et à mon rythme.** (31 décembre 2026 : « même quand il l'a montré j'ai pas compris ».) La bulle dit l'idée en deux phrases, le coup qui fait mal d'abord ; « Montre-moi » joue la suite coup par coup, une phrase chacun, au doigt, et s'arrête sur le coup qui explique, jamais sur un sacrifice. Elle dit aussi pourquoi je ne peux pas prendre (la pièce est clouée) et ce que coûtent mes autres réponses, toutes essayées. Une attaque que je peux simplement prendre n'est pas une raison (`punish`, `core/relecture.ts`). Remplace les quatre coups qui défilaient seuls et le « de 35 à 19 % ». La pique du Némésis ne vient que s'il reste de la place.
- **Mon idée a droit à une réponse.** (31 décembre 2026 : « mais je sais même pas en quoi le sacrifice marche ».) Pendant « Montre-moi », l'échiquier est à moi : je joue le coup qui me trotte dans la tête, il répond (`core/etsi.ts`), et j'en rejoue un autre si je veux. Un coup interdit dit pourquoi (la pièce clouée). Le verdict est une mesure, pas une phrase : sur 200 idées tirées de mes erreurs et relues à fond, 198 bons verdicts. Une punition à plus de deux coups n'est pas racontée, c'est là que les phrases étaient fausses. Aucun bouton de plus ; quand la suite ne conclut rien, « Montre-moi » disparaît.
- **Chaque phrase se prouve avant de s'afficher.** (1er janvier 2027 : « c'est à cause de pion prend f5, mais je peux juste reprendre là ? ».) Ce que je perds doit être encore perdu plus loin, et le bon coup doit l'éviter ; une attaque doit vraiment menacer ; un gain doit rester. Sinon la phrase disparaît, et il reste la mesure : « 52 % avant, 34 % après ». Quand une reprise a l'air évidente, chaque façon de reprendre est essayée, et sa réponse vient tout de suite, une ligne chacune (`core/verifie.ts`). Mesuré sur 80 erreurs jamais vues, par un juge à part (`nemesis/coach/juge.py`) : 30 textes contenaient une phrase fausse, 4 maintenant. Prix : deux à trois secondes de plus, avec « Je vérifie. »
- **La bulle explique, l'échiquier montre.** (2 janvier 2027 : la liste de coups numérotée « remplace le Montre-moi en moins lisible, autant faire un texte avec des phrases » ; Chessigma est la référence donnée par Matthieu, pour l'idée, jamais pour les dessins ni les textes.) Partout la même forme : un sceau si un coup est jugé, le coup en gras et avec des mots (« Fou e7 »), deux ou trois mots de verdict, la perte à droite (« −12 % ») ; dessous, une phrase courte : le résultat et le moyen, puis « si tu reprends… » (`titre`, `sceau`, `enMots` dans `ui/notation.ts`, `phrases` dans `ui/faute.ts`). Le sceau est la seule couleur de la bulle. « Montre-moi » joue les coups, la bulle ne les liste pas. Essayés et écartés : la perte en rouge, la liste de coups, les pièces dessinées en grand.
- **Toujours pourquoi, si c'est prouvé.** (1er janvier 2027, son choix : un coach qui dit pourquoi, pas seulement « ta position baisse ».) Quand rien ne se perd, on compare la suite de mon coup et celle du bon, et on dit ce qui change : il menaçait déjà ce coup, ma pièce ne garde plus une case, la finale de pions est perdue, mon roi ne roquera plus (`core/change.ts`). Chaque idée est défaite sur l'échiquier : si le moteur ne rend pas la moitié de la perte, on se tait. Puis, rarement, le coup d'avant : « Ça commence au 14e coup : en g2, ta dame ne garde plus d3 », seulement si ce coup coûtait déjà. Ces phrases ne donnent jamais le bon coup. Écartés : « sa tour devient très forte » (pas clair), « un pion de moins au bout de la suite » (flou, ou faux une fois sur deux).
- **Une règle à retenir.** (2 janvier 2027, gardée par Matthieu.) Sous l'explication d'une erreur, une question qui sert dans une autre partie (« Avant ton plan, demande-toi ce qu'il menace »), jamais une case ni le coup d'ici. Toujours les mêmes phrases, pour qu'elles restent. Si la cause prouvée n'en donne pas, rien, et la pique revient.
- **Un endroit, une seule voix.** (2 janvier 2027, son choix.) Contre le Némésis, seul le Némésis parle, « Conseil » compris. Le coach parle dans les leçons, les ouvertures et les erreurs.
- **L'usure se dit.** (31 décembre 2026 : « j'ai pas fait de grosses erreurs mais la position s'est quand même vachement détériorée ».) Le Némésis ne rend rien, donc les coups à 1 ou 2 % s'additionnent. À partir de 9 % de baisse, il le dit une fois pendant la partie, avec ce qu'il prépare. À la fin, si aucun coup n'explique la moitié de la baisse, la glissade est le titre du bilan, et 6 % fondus sans faute ont leur ligne, avec le bon coup qui revenait (`core/usure.ts`). Remplace « Un seul coup t'a coûté cher », qui était faux dans ce cas.
- **Son piège est toujours reconnu.** Un téléphone lent mesure mal ; un piège connu garde la mesure et la punition calculées à tête reposée.
- **Tout s'écrit seul.** Les raisons viennent, dans l'ordre, du cours, de la suite du moteur, puis de l'échiquier (`core/explique.ts`). Une erreur que le coach a déjà expliquée a son texte (`core/coach.ts`) : un agent qui teste ses idées au moteur, se fait contrôler puis contredire (`nemesis/coach/`). Partout ailleurs, des règles. Jamais un modèle de langue seul à l'écran : sans moteur, un texte sur deux contenait une chose fausse (mesuré le 31 décembre 2026).
- Remplace « Le bot te torpille », « Ta revanche en ouverture » (toujours dans Progrès, axe Ouverture) et « Refaire ton ouverture ».

## Début et suite

Demandé le 1er janvier 2027 : « il y a vraiment plusieurs niveaux de maîtrise », sans charabia dans l'app. Deux mots, pas quatre niveaux, pas d'escalier : l'app dit où je perds, et on travaille là (`core/etape.ts`).

- **Début** : je me trompe dans les coups du cours, en vraie partie, bien plus que dans mes autres ouvertures. **Suite** : sorti du cours, sur dix coups, je perds plus que l'adversaire, et plus que d'habitude.
- **Le hasard ne s'affiche pas.** Dix parties au moins, et un seuil qui tient compte du nombre d'ouvertures regardées. Mesuré sur 488 rapides : une seule étiquette, le Gambit Dame accepté (11 erreurs sur 74 passages, 4 sur 100 ailleurs). L'Est-Indienne semblait en mériter une ; l'écart pouvait venir du hasard.
- **L'étiquette mène à ce qu'il faut faire.** Sur la page de l'ouverture, le bouton jaune devient « Revoir le début » et ouvre la ligne qui repasse par mon erreur la plus fréquente. Dès que je touche un coup, « Apprendre » revient.
- **Où j'en suis, en trois comptes** (1er janvier 2027 : « pas une fiche, juste quelques infos rapides, vraiment précises »). Sous l'échiquier d'une ouverture : lignes principales apprises, bons coups du cours dans mes rapides, parties tenues ensuite (dix coups chacun sans perdre plus que l'adversaire). Des comptes, jamais une note. Jaune seulement si « à revoir » est prouvé. Moins de dix parties ou de dix passages : le compte ne s'affiche pas.
- **Une icône par mot, la même partout** : un seul chemin, le départ allumé pour le début, l'arrivée pour la suite.
- Elle part quand mes vraies parties ne montrent plus le problème. Réussir contre le Némésis ne suffit pas.
- Repris de Chess.com (l'écart du cours mène à la ligne), Duolingo (une seule étape suivante), Khan Academy (une icône par état).

## À toi de jouer (les ouvertures)

- Mesuré en décembre 2026 sur 471 rapides : 338 grosses erreurs avant le 12e coup, dont 23 seulement dans une position de mes lignes. Les autres viennent 3 à 7 coups après. C'est donc là qu'on s'entraîne ; mes lignes restent, à un geste.
- Les ouvertures sont mélangées dans une séance.

## Progrès

- **Mes ouvertures d'abord.** Un tableau sur toutes mes rapides : une barre gagnées, nulles, perdues, et l'Elo gagné ou perdu, les plus jouées en haut. Sous chaque nom, la première chose à corriger. Remplace mes victoires et mes quatre semaines (29 décembre 2026).
- **Comprendre, pas compter.** Une leçon dit ce que je ne comprends pas dans une ouverture : un geste qui revient, dans plusieurs parties et à deux périodes, et sa raison (une case, une pièce, un moment). Une gaffe isolée n'y entre pas. Une à trois idées, jamais plus. Écrites une fois à partir de mes parties, contrôlées au moteur (`scripts/lecons`) : les petits modèles gratuits essayés se trompent sur les échecs une fois sur deux.
- **La partie se raconte d'abord.** Une position arrive toujours avec son histoire : un petit film, une seule fois. Il va lentement et il raconte : une phrase à la fois, en grand, sous l'échiquier, et la partie s'arrête le temps de la lire (ce que je voulais, ce qu'il prépare, comment on en arrive là). La dernière phrase ne donne jamais la réponse. Une imprécision, une erreur ou une gaffe porte son signe sur sa case et sous l'échiquier (?!, ?, ??, mêmes seuils que l'analyse des parties), et la phrase dit combien elle coûte. Si c'est à moi de trouver, la faute qu'il vient de faire n'est signalée qu'après ma réponse. « Passer » y met fin, toucher un coup aussi. La position suivante reprend là où la partie se sépare, sans tout redire. Puis « ce qui coince » (rouge), « le conseil » (fond vert), et la règle à retenir (fond jaune). **Une règle dit toujours pourquoi** : une phrase par ligne, la situation puis, en gras, ce qu'il faut faire ; quand il y a deux cas, ce qui les distingue est écrit. La leçon finit par ses règles, seules à l'écran.
- **Dans une leçon, des flèches expliquent** (les parties contre mon Némésis ont les leurs, voir « L'idée de son coup »). Trois couleurs : rouge ce qui me fait mal, vert la bonne idée, orange à surveiller. Bordées de clair, pour se lire sur les trois fonds et les trois plateaux.
- **Est-ce que je la refais ?** L'app répond seule à chaque nouvelle rapide : chaque idée a une règle qui se lit sur l'échiquier (`src/core/suivi.ts`, `scripts/lecons/regles.json`). L'accueil dit « Refait » ou « Réussi » pour les parties de la journée, l'erreur d'abord, deux lignes au plus, chacune dite comme une chose à faire (`src/data/phrases.json`). La leçon montre mes cinq dernières fois. Une idée est acquise quand je l'ai réussie assez de fois de suite pour que ce ne soit plus un hasard, vu mon taux d'erreur d'avant ; la suivante prend alors sa place sous le nom.
- **Une erreur qui revient.** Chaque nuit, après l'analyse, l'app cherche seule les gestes d'ouverture qui me coûtent encore et encore et dont aucune leçon ne parle (`core/neuf.ts`, `scripts/nouvelles.ts`) : le même coup, trois parties au moins, à une semaine d'écart, presque à chaque fois, et la même raison ou le même meilleur coup. Des règles d'échecs trouvent les faits ; un modèle de langue peut ensuite redire les phrases (`core/redire.ts`), jamais en ajouter : mêmes coups, mêmes chiffres, mêmes camps, aucune idée nouvelle, sinon la phrase des règles reste. Deux au plus, dans « Nouvelles », dans Leçons ; lue, elle ne revient que si je la refais.
- **Parmi 100 joueurs à 1900** (mon Elo, arrondi) : six nombres, ma place parmi eux ; à 50, je suis au milieu. En couleur seulement si l'écart est sûr. Un point sur un trait, puis « 2,5 % perdus par coup » : essayés, pas compris (30 décembre 2026). Un chiffre a le droit d'être là s'il se dit en une phrase. Le reste est derrière chaque nombre, avec le radar.
- **La carte joueur.** Le radar me compare à mes adversaires, dans les mêmes parties : ils ont mon Elo, donc aucun barème inventé. Le trait pointillé, c'est eux ; au-delà, je fais mieux.
- Six axes : trois phases (ouverture, milieu, finale), trois situations (conclure, défendre, punir). Chacun ouvre cinq positions ; Finale mène aussi aux leçons, Conclure à une vraie partie à finir.
- **Le hasard ne se dessine pas.** Un écart est réduit d'autant plus qu'il peut venir du hasard ; « Mieux » et « Moins bien » demandent un écart d'au moins deux fois son erreur, sur 200 parties. Sinon l'écran le dit.
- Défendre se mesure après le 12e coup : avant, mes adversaires sont plus souvent un peu moins bien dans des positions faciles, et la comparaison est fausse.
- En haut, mon Elo ; en bas, toutes mes parties. Un chiffre qui n'explique rien n'est pas affiché (la vitesse de mes coups, l'heure de la journée).
- **Le résultat d'une ouverture, c'est la sortie.** Sur la page « Mes parties » d'une ouverture : mes chances après 12 coups, presque trois fois plus stables que le score, avec leur marge ; qui quitte la ligne le premier ; puis la suite, dite seulement quand elle dépasse le hasard. Pas de deuxième classement dans Progrès : le tableau de mes ouvertures suffit.
- **La preuve que ça sert**, en bas : « Tes lignes apprises », la réponse en une phrase, puis trois nombres : mes erreurs sur 100 avant d'apprendre, depuis, et là où je n'ai pas appris.
- **Le jeu, c'est ce qui existe déjà.** Gamifier n'ajoute ni bloc, ni points, ni vies, ni défi, ni série de jours (essayés et retirés le 30 décembre 2026) : on raconte mieux. Une séance est une revanche : contre qui, là où la partie m'a échappé ; trouvé, elle est « reprise » et la courbe remonte ; à la fin, combien de reprises, qui m'échappe encore, et un bouton pour y retourner.
- **Le plan oublié.** Entre le 8e et le 30e coup, je laisse filer la position sans gaffe dans 22 % de mes rapides, mes adversaires dans 15 % (452 parties, décembre 2026). Une fois sur deux, un même bon coup restait possible à trois de mes tours ou plus. La nuit, l'app en fait une leçon (`core/plan.ts`) ; le titre ne donne pas le coup.
- **L'explorateur est aussi dans les leçons**, par le même bouton qu'ailleurs ; fermé tant que je cherche.
- **Un nom dit ce que c'est, en un mot ; la phrase dessous dit ce que je fais** (31 décembre 2026). Testé par quelqu'un qui ne connaît pas l'app : « Toi contre toi », « Tes lignes apprises » et « Les retourner » n'étaient compris par personne. Un lieu porte un nom (Erreurs), un bouton porte un verbe (Rejouer). Un mot veut dire une seule chose, partout. Un seul nom propre : Némésis, toujours avec sa phrase. Jamais une question de sondage.
- **Le coach est un cavalier** tourné vers ce qu'il dit, sans pastille autour : une silhouette qu'on reconnaît en tout petit. Le Némésis est le pion noir.
- **Un coup s'écrit d'une seule façon** : la pièce dessinée, puis la case (31 décembre 2026 ; avant : lettres anglaises, françaises, ou figurines selon l'écran). `figs`, dans `ui/notation.ts`.
- **Le premier indice est une question**, pas la pièce : celle que je devrais me poser. Puis la pièce, puis la case.
- **La carte de l'accueil ouvre la journée**, une partie par écran. Le film seul ne s'ouvre plus que depuis l'analyse : deux vues presque pareilles, c'était une de trop.
- **Un titre répond ou nomme, il n'intrigue pas.** Si je dois demander ce qu'un écran veut dire, c'est l'écran qui a tort.

## Revenir

- La croix, la flèche, « Terminer » et le retour du téléphone font la même chose : la page d'avant, à la hauteur où je l'ai laissée (app/nav.ts).
- Une séance quittée ne reste pas derrière moi. Depuis la partie, je retrouve ma réponse, pas la question suivante. Le débrief rouvre sur la même carte.

## À lui de jouer

- On s'entraîne sur ce que mes parties montrent, pas sur toutes mes fautes en vrac. Mesuré en décembre 2026 contre mes adversaires, à danger égal, puis retrouvé en novembre : je me fais punir plus souvent qu'eux par un coup calme (ni échec, ni prise), et c'est mon seul écart net.
- La position part juste après ma gaffe, vue de mon côté comme en partie. Je joue le coup de l'adversaire.
- Une position n'y entre que si la réponse est calme, nettement la meilleure, et si le coach peut dire ce qu'elle menace.
- La mesure se refait chaque mois. Si l'écart ne baisse pas, l'exercice laisse la place.

## Méthode pour les lignes (Chessreps)

- Je joue moi-même depuis le coup 1.
- Le coach explique chaque coup la première fois.
- **Le reste suit mes coups, lui aussi.** Contre 1.c4, 1.Nf3, 1.f4, 1.b3, 1.g3, 1.b4 et les Siciliennes sans d4, le cours part de ce que je joue (…c6, …c5, …d5, …e5) et finit tôt : une mise en place et un plan, pas de la théorie. (Décembre 2026 ; remplace 23 lignes jamais apprises qui enseignaient d'autres coups.)
- **Le coach nomme le piège, là où mon niveau tombe dedans.** Maia joue tout le cours comme un 1900, Stockfish juge ses coups : 44 positions sur 794 ont un réflexe joué au moins une fois sur cinq qui coûte 6 points de chances ou plus. Là seulement, le coach dit le coup, sa réponse et ce qu'il coûte, à la place de la phrase sur le coup adverse. Une remarque qui répète l'évident n'entre pas (décembre 2026 ; `scripts/trunk/reflexes.py`).
- Un seul arbre par ouverture.
- **Le cours suit ce que je joue, tant que c'est bon.** À une position, un seul coup enseigné : le mien s'il tient au moteur et en théorie, sinon la réponse la plus forte (contre 2.f4 : 2…d5). L'ancien choix reste dans les données, sous « Anciennes lignes », et l'app ne le liste pas.
- Une ligne entre au cours si trois choses l'appuient : la théorie, le moteur (moins d'un demi-pion perdu) et la fréquence chez mes adversaires. Revu en entier le 24 décembre 2026.
- Les réponses adverses se rangent de la plus jouée à la plus rare, et une ligne montre toujours ses coups sous son nom.

## Le fil

Pour une ouverture traitée à fond (le Gambit Dame accepté, puis le Gambit Dame refusé).

- **Des idées, pas des lignes à réciter.** L'ouverture est rangée en quelques idées (« Son fou quitte c8 : Qb3 »). La même idée sert contre plusieurs 3es coups ; chaque ligne en montre une. La page de l'ouverture reste rangée par coup adverse : l'échiquier est toujours le menu.
- **Toucher une variante la lance.** Pas de bouton « jouer » en plus (refusé le 27 décembre 2026) : la rangée entière lance la leçon suivante, la flèche à droite montre les lignes. Sur une rangée : le nom, ce que j'en tire, la fréquence, la barre. Le reste se découvre en jouant.
- **L'app sait quoi faire ensuite.** Un seul bouton, « Continuer » : revoir ce qui est dû, apprendre la ligne suivante, reconnaître l'idée, passer à la suivante. On ne quitte pas l'ouverture.
- **Reconnaître l'idée.** Après les lignes d'une idée, quelques positions où elle marche, et au moins une où elle échoue. L'app rappelle ce que j'y ai joué en partie.
- **Chaque coup se raconte.** Une phrase par position : ce qu'il vient de faire ou ce qu'il veut, puis pourquoi ce coup y répond. Jamais un ordre seul (« Frappe le fou », « Développe »). Son coup et sa fréquence en petit, l'explication en grand. Écrites à la main (`scripts/trunk/mots.json`, une par position), relues par un contrôle : les cases dites attaquées, gardées ou clouées le sont vraiment.
- **Je rejoue tout, à chaque fois.** Chaque ligne se joue à la main depuis le coup 1, en leçon comme de mémoire : c'est la répétition qui imprime le début. Rien ne défile tout seul. Là où je sais déjà, il répond du tac au tac.
- Large et profond : une réponse à chaque coup courant (environ 10 % à cet endroit), et plus loin sur les plus joués.
- **La théorie choisit le coup, la fréquence choisit l'ordre.** Mon coup est celui de la théorie ou la réfutation connue, vérifié au moteur, avec sa raison. Les parties réelles (Lichess, mon niveau) disent seulement par quoi commencer ; Maia ne sert qu'à deviner quand elles manquent. Une ligne rare vient après toutes les autres, repliée, hors du total.
- **Ce que vaut une ligne se voit et s'entend.** Ce qui compte n'est pas la longueur sue, c'est ce que la ligne m'apporte (demande du 27 décembre 2026). Chaque ligne a un rôle : la **principale** (une par idée, la plus jouée quand il ne se trompe pas), celles **où il se trompe** (une réfutation, ou une imprécision punie), **ses autres coups**. Et un résultat, lu par Stockfish à la fin de la ligne : Gagnant dès +1,5, Avantage dès +0,5, Petit plus dès +0,2, Égalité, À défendre sous −0,45. Même mot, même vert, même chiffre dans la liste et dans la bouche du coach : au départ, quand il se trompe, à la fin.
- **La fin d'une ligne dit pourquoi, puis quoi faire.** Arriver à +0,8 n'apprend rien si je ne sais pas d'où ça vient. À l'arrivée, le coach donne le résultat, une phrase sur ce que j'ai, et le plan ; ses trois premiers coups au plus se dessinent sur l'échiquier, numérotés. Chaque plan est vérifié par Stockfish contre ses meilleures réponses. Une ligne fréquente qui s'arrête avant que la position s'explique va plus loin, sur les réponses les plus jouées. Fait pour les 722 lignes : une phrase de fait précis, une ou deux de plan, jamais « avantage net ».
- **Le plan se joue.** Une ligne sur trois s'arrête en plein échange ou juste avant que du matériel tombe (mesuré le 27 décembre 2026) : « s'il prend c6, reprends » ne suffit pas, je veux voir l'avantage arriver. Après l'arrivée, « Jouer le plan » : il répond, la flèche montre chaque coup, et ça s'arrête quand la position est calme, avec ce que j'ai gagné. Puis « Et s'il joue … ? » pour sa deuxième réponse, puis la ligne de mémoire. Ses coups sont ceux qu'un humain de mon niveau joue le plus (Maia 3), les réponses nommées dans le plan d'abord ; les miens sont ceux de Stockfish, ou ceux des grands maîtres quand ils se valent. Rien n'est noté et rien n'est à apprendre par cœur. Suites calculées d'avance (`scripts/trunk/suites.py`) ; en bas de bulle, quelques mots lus sur l'échiquier (« Reprends du pion. »). Au bout, d'abord le matériel, puis la sécurité de son roi, le dynamisme (temps d'avance, cases, colonne), la structure : deux faits au plus, vérifiés sur la position.
- **Je sais toujours où je suis.** En haut : l'ouverture, et dessous le nom officiel de la variante. Pas en révision, où il soufflerait la réponse.
- **La barre et les signes d'une analyse.** Dans une ligne, une barre d'évaluation (au-dessus de l'échiquier sur téléphone, à sa gauche sur ordinateur), de mon côté. Une faute adverse porte son signe sur sa case, et le coach la chiffre : « 5…Nf6 est une imprécision : tu passes de +0,2 à +1,2 ». Mêmes seuils que l'analyse des parties : ?! dès 5 % de chances perdues, ? dès 10 %, ?? dès 20 %. La barre ne baisse sur un coup enseigné que s'il perd vraiment (2 % de chances) face au meilleur, mesurés à effort égal : c'est le cas de 3 % des coups. Une faute dont part toute une idée (« il sacrifie en f7 ») se lit sur l'idée. Les évaluations sont calculées d'avance (`scripts/trunk/valeur.py`, puis `roles.py`) : aucun moteur ne tourne pendant la leçon.
- Aucun coup enseigné ne coûte plus de 9 % de chances tant que je ne suis pas gagnant : un test le vérifie. Une ligne déjà rencontrée dit « Vue 3 fois en partie ».
- **Pourquoi ici et pas là.** Quand un coup gagne dans une position et échoue dans sa voisine, les deux sont posées côte à côte (« Reconnaître l'idée »).

## Après la ligne

- **Et s'il dévie ?** Une ligne sue sans faute est suivie de deux vraies variantes au plus : les endroits, après mon 3e coup, où une autre ligne de la même idée se sépare de celle-ci. D'abord ce qu'on me joue le plus, puis le plus tard dans la ligne. Il dévie, je réponds, et la partie continue jusqu'à cinq de mes coups ; un coup que je n'ai jamais appris est montré, pas demandé. L'écart reste dans la variante que j'apprends : « et s'il joue …c6 ? » au milieu du Gambit Dame refusé, c'est une autre leçon. Un écart déjà posé laisse la place aux autres. Découvrir une position ici ne la compte pas comme apprise. Pas en révision : elle doit rester courte.
- **Jouer la suite.** Depuis la dernière position, dix coups contre mon niveau, sans aide, puis mes chances au départ et à l'arrivée. Mesuré en décembre 2026 : c'est après le 9e coup que je perds plus que mes adversaires, là où les lignes s'arrêtent. Remplace « Voir la ligne » à la fin d'une ligne.
- **La révision ne souffle pas.** Les lignes viennent dans le désordre, et le nom n'apparaît qu'une fois que les coups joués ne laissent plus de doute.

## Principes

- **Peu de notions, peu de texte.** Une bulle, jamais « 1/2 ». Noms officiels des variantes. Pas de codification, pas de pastilles (sauf ce que vaut une ligne, les étiquettes du Némésis, et les signes ?! ? ??), pas de notion de « sortie du cours ».
- **Liberté.** Enchaîner sans « reviens demain », revenir en arrière, explorer partout, retourner l'échiquier.
- **Vivant, mais utile.** Le style : entre la joie de Duolingo et la sobriété. Un mouvement répond à un geste, ou montre quoi faire ; rien ne tourne pour décorer. Tout est dans `ui/motion.ts` : ça part vite et ça se pose en douceur.
- **La navigation reste en place.** Changer d'écran : un fondu court et un tout petit pas (10 px) du côté d'où l'on vient. Aucune page ne traverse l'écran. Si je touche un échiquier, c'est lui qui grandit et la page se fond autour. Les barres ne bougent jamais. Un seul mouvement à la fois : films et courbes attendent que l'écran soit posé (`settled`), et une page arrive déjà remplie.
- **Pro avant drôle.** Une seule courbe de mouvement, sans rebond : le personnage et les pièces peuvent sourire, pas l'interface.
- **Montrer un coup : une flèche.** Une seule, fine, coudée pour le cavalier, et seulement pour dire le coup à jouer (leçon, réponse, deuxième indice). Elle reste jusqu'au coup, rien ne bouge, et toucher la case d'arrivée suffit. Ailleurs, pas de flèches : ni sur la page d'une ouverture, ni pour des plans. Essayés et refusés : la boucle, le trajet rejoué, l'ombre, le point.
- **L'idée de son coup : prise, attaque, menace** (2 janvier 2027, choisi sur image). Contre mon Némésis, sur mon erreur, dans « Montre-moi » et dans la relecture : une flèche fine qui passe **sous** les pièces, et un anneau autour de ce qui est visé. Une seule forme, d'une couleur pleine, à peine plus large vers la pointe : ni dégradé, ni contour, ni fond dans l'anneau (le dégradé a été refusé). Courbe pour un cavalier qui joue. Prise en brique, attaque en bleu, menace en violet et en pointillé, parce qu'elle n'a pas encore eu lieu. Les teintes sont réglées pour chaque échiquier (`--fl-*`), jamais de rouge vif, aucune icône.
  - **Elle ne montre que ce que la phrase dit, et seulement si l'échiquier le confirme** (`core/idee.ts`). Une phrase vague, ou « ton pion » quand il y en a deux : pas de flèche. Une seule idée à la fois.
  - Sa prise s'annonce : la flèche part, puis la pièce la suit. Mes coups n'ont pas de flèche. Toujours au doigt, coup par coup.
- **La lumière, pas le mouvement.** Seule une pièce qu'on joue se déplace (150 ms). Le reste répond en s'éclairant : trouvé, la case passe au vert ; refusé, au rouge ; « à toi », l'autre camp pâlit. Rien ne se soulève, ne vole, ne rebondit.
- **Rien n'est muet.** Toucher une pièce qui ne se joue pas, ou un échiquier fermé, donne toujours une réponse : quel camp joue, ou le bouton qui suit.
- **Jamais figé.** Une page s'affiche avant de tout calculer : ce qui est à l'écran d'abord, le reste ensuite, par petits morceaux.
- **L'explication passe avant la courbe.** Si la place manque, c'est la courbe qui se tasse.
- **L'échiquier ne bouge pas.** Partout où l'on joue sur téléphone : l'échiquier en haut, ce qu'on me dit juste dessous, les boutons sous le pouce. Rien à faire défiler pour lire ou agir.
- **Un coach, un explorateur.** Le coach parle dans les leçons et les analyses, au même endroit. L'explorateur s'ouvre par le bouton de la barre du haut et prend la place de ce qui est sous l'échiquier.
- **Trois objets, partout.** L'échiquier, tes chances en grand, la courbe. Un film et un exercice ont la même scène : dans un exercice, la courbe de la partie s'arrête au coup, puis va là où mène le coup joué. Trouver, c'est la voir remonter. Pas de nombre pendant la question, ni dans « À lui de jouer » : trouver ne doit jamais ressembler à perdre.
- **Rien n'apparaît de nulle part.** L'objet touché grandit jusqu'à sa place sur l'écran suivant et y retourne au retour ; le reste se fond. Aucun autre effet de passage.
- **L'onde se mérite.** (31 décembre 2026 : « quand on les enchaîne c'est pas ouf visuellement, même si une fois ça va ».) Dans une suite de coups, chaque bon coup éclaire sa case et sonne ; l'onde ne part que sur le dernier, si la ligne est sans faute.
- **Trouver fait du bien.** Une bonne réponse répond aux sens, jamais par un mot de plus : une onde de lumière part de la case, le cadre passe du jaune au vert, deux notes de bois, une vibration brève. Chaque bon coup de suite sonne un peu plus haut ; une erreur repart du bas, avec deux coups sourds qui disent non sans punir. Le bilan rejoue la séance, une note par courbe. Court (moins d'une seconde), plus bas que le bruit des pièces, et rien ne retarde le coup suivant. Pas de confettis, pas de jingle.
- **Une seule matière : une pièce de bois qu'on pose.** Choisi à l'oreille le 30 décembre 2026 (« c'est parfait »), après une dizaine d'essais refusés : sons calculés, notes, instruments, claviers, banques de sons d'interface, feutre. Ce qui fait plaisir, c'est l'attaque : un « tic » de deux millisecondes, un corps en bois éteint en vingt, une traîne presque inaudible, aucun aigu qui pique. **Ne jamais adoucir l'attaque.** Tout sort d'un seul fichier (`src/assets/pieces.wav`, fait par `scripts/sons.py` avec des enregistrements libres). Jamais deux fois la même version de suite : six pour un coup, quatre pour une prise. Chaque sorte de coup a son son : la prise claque, le roque glisse puis pose le roi et la tour, l'échec serre trois chocs, le mat laisse tomber le roi ; l'adversaire sonne plus bas et plus loin. Le son tombe quand la pièce arrive. Les boutons et les onglets sont muets.
- **Le son est allumé**, et se coupe dans Réglages avec les vibrations (demandé le 30 décembre 2026 ; avant, silencieux par défaut).
- **Le jaune, c'est pour agir.** Bouton principal, onglet où je suis, coach. Les données, les icônes et les liens sont neutres ; vert et rouge disent seulement bien ou mal. (Deux exceptions : la carte joueur, et la règle à retenir d'une leçon.)
- **Un seul bord.** Titres, cartes et boutons partent de la même ligne, à 20 px, sur tous les écrans.
- **Une partie se lit en deux onglets.** « Analyse » : la partie d'un coup d'œil, sans défiler. « Coup par coup » : l'échiquier.
- **Style.** Structure pro et sobre, la vie dans les détails. Les données à un geste. Mobile d'abord.
- **L'app installée se met à jour seule.** Au retour dans l'app, si le site a changé, elle se recharge ; jamais au milieu d'un exercice.

## Règles de travail

- **Une entrée, une sortie.** Tout ajout dit ce qu'il remplace.
- **Un essai jouable d'abord.** Un changement de sensation (animation, rythme, parcours) se teste dans un artifact fait avec le vrai code, avant la mise en ligne.
- **Écran par écran.** On améliore ce qui existe, jamais de zéro.
- **Avant / après sur mes vrais écrans** avant de mettre en ligne.
- **Une semaine.** On laisse vivre un changement une semaine avant de le juger.

## Soustraction réversible

- Les cycles chronométrés (Woodpecker), la liste des fautes par type et l'onglet Exercices sont partis en décembre 2026 ; leur code est dans l'historique.
- Le secondaire passe dans Réglages, section « Fonctions optionnelles » : 4 à 5 interrupteurs au plus, éteints par défaut (Finales si je le décide).
- Arena est courte : 12 coups, puis un verdict en pourcentage. L'adversaire entre toujours dans l'ouverture choisie. Elle se lance aussi depuis une partie dont l'ouverture a mal tourné (35 % ou moins au 12e coup) : l'adversaire en rejoue alors les coups. Sur l'accueil, cette ligne prend la place d'« Apprendre une ligne » s'il y en a déjà trois.
- Le code mort se supprime (chemin pion → dame).
