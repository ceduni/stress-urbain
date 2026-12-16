-- Migration 015
-- Retire les questions sur le moment où le problème se produit,
-- pour alléger encore le formulaire.
--
-- Comme pour la migration 012, les questions sont désactivées et non supprimées,
-- pour garder une trace de l'ancien formulaire. Les réponses déjà données restent en base.

BEGIN;

UPDATE report_questions
SET active = FALSE
WHERE code IN (
  'time_of_day',      -- À quel moment le problème est-il le plus présent ? (matin, midi, soir, nuit)
  'school_period',    -- À quel moment de la journée scolaire étiez-vous là ? (zone école)
  'daycare_period',   -- À quel moment étiez-vous là ? (zone garderie)
  'drainage_timing'   -- Quand le problème apparaît-il ? (catégorie drainage)
);

COMMIT;
