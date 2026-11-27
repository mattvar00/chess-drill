-- Maia : pour chaque demi-coup d'une partie analysée, la probabilité du coup joué à cinq niveaux (1100 à 2700),
-- en dixièmes de −ln p. Sert au profil « face à tes adversaires » (core/skill.ts). Rempli par scripts/maia.ts, chaque nuit.
ALTER TABLE analyses ADD COLUMN mp TEXT;
