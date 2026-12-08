-- Migration 012
-- Formulaire allégé.
--
-- Le formulaire commence maintenant par les questions sur le problème,
-- puis il demande le ressenti avec seulement le niveau de stress et la nature du stress.
-- La plupart des questions deviennent facultatives.
--
-- Les questions retirées sont désactivées, pas supprimées, pour garder une trace
-- de l'ancien formulaire. On pourra les supprimer plus tard.

BEGIN;

-- 1. Questions générales retirées du formulaire
UPDATE report_questions
SET active = FALSE
WHERE code IN (
  'impact',               -- Quel effet ce problème a-t-il eu sur vous ?
  'safety_feeling',       -- À quel point vous sentiez-vous en sécurité ?
  'problem_persistence',  -- Depuis quand ce problème est-il là ?
  'travel_mode',          -- Comment vous déplaciez-vous ?
  'visit_frequency'       -- À quelle fréquence passez-vous par là ?
);

-- 2. Tout devient facultatif...
UPDATE report_questions
SET is_required = FALSE
WHERE active = TRUE;

-- ... sauf la question principale de chaque catégorie, celle qui dit ce qui ne va pas.
-- Le niveau de stress reste obligatoire, il est géré directement par l'application.
UPDATE report_questions
SET is_required = TRUE
WHERE code IN (
  'accessibility_issue', 'accessible_toilet_issue', 'baby_changing_issue',
  'bike_parking_issue', 'cleanliness_issue', 'continuity_issue',
  'crossing_issue', 'crossing_time_issue', 'drainage_issue',
  'equipment_issue', 'intersection_conflict', 'lighting_issue',
  'noise_source', 'obstacle_type', 'parking_issue',
  'platform_issue', 'playground_issue', 'seating_issue',
  'shelter_damage', 'sign_issue', 'stop_information_issue',
  'surface_issue', 'toilet_issue', 'traffic_issue',
  'transport_access_issue', 'walkway_issue', 'wayfinding_issue',
  'weather_shelter_issue', 'winter_issue'
);

-- 3. Ordre des questions dans une catégorie : la question principale passe en premier
UPDATE report_questions SET display_order = 60 WHERE code IN ('walked_on_road', 'incident');

-- 4. "À quel moment le problème est-il le plus présent ?" décrit le problème,
-- elle passe donc avec les questions sur le problème, à la fin.
UPDATE report_questions
SET section = 'category', display_order = 90
WHERE code = 'time_of_day';

-- 5. À l'école et à la garderie, on pose déjà "À quel moment étiez-vous là ?".
-- Pour éviter le doublon, "À quel moment le problème est-il le plus présent ?"
-- n'est plus posée dans ces cas-là. On remplace ses cibles "toutes les zones"
-- par une cible par zone, sans les zones qui ont déjà la question scolaire ou garderie.
INSERT INTO report_question_targets (question_code, zone_code, category_code)
SELECT DISTINCT 'time_of_day', pair.zone_code, target.category_code
FROM report_question_targets AS target
JOIN zone_problem_categories AS pair
  ON pair.category_code = target.category_code
WHERE target.question_code = 'time_of_day'
  AND target.zone_code IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM report_question_targets AS zone_question
    WHERE zone_question.question_code IN ('school_period', 'daycare_period')
      AND zone_question.zone_code = pair.zone_code
      AND zone_question.category_code = pair.category_code
  )
ON CONFLICT DO NOTHING;

DELETE FROM report_question_targets
WHERE question_code = 'time_of_day'
  AND zone_code IS NULL;

COMMIT;
