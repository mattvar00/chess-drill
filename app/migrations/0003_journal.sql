-- Journal d'entraînement : une ligne par coup à trouver (cours, faute, Arena). On n'y fait qu'ajouter : deux appareils
-- ne peuvent donc pas s'écraser. Les cartes de révision (une par position) se recalculent à partir de lui.
CREATE TABLE journal (
  account_id TEXT NOT NULL REFERENCES accounts(id),
  id TEXT NOT NULL,           -- créé par l'appareil
  t INTEGER NOT NULL,         -- moment de la réponse (ms)
  k TEXT NOT NULL,            -- position (FEN sans les compteurs)
  uci TEXT NOT NULL,          -- le coup attendu
  r INTEGER NOT NULL,         -- 0 raté, 1 trouvé avec aide ou après un essai, 2 trouvé du premier coup
  src TEXT NOT NULL,          -- cours, faute, arena, import
  ref TEXT NOT NULL,          -- variante, faute ou partie d'où vient la question
  ivl REAL,                   -- import seulement : l'intervalle (jours) qu'avait l'ancienne progression
  rcv INTEGER NOT NULL,       -- moment de la réception par le serveur (curseur de synchronisation)
  PRIMARY KEY (account_id, id)
);
CREATE INDEX journal_rcv ON journal (account_id, rcv, id);
CREATE INDEX journal_k ON journal (account_id, k);
