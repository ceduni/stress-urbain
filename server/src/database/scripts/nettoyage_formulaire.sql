-- Nettoyage du formulaire, à lancer UNE SEULE FOIS sur une base déjà installée
-- avec les anciennes migrations 010, 011, 012 et 015.
--
-- Ces migrations ont été remplacées par 010_formulaire.sql, qui crée directement
-- le formulaire actuel. Une base créée de zéro avec la nouvelle 010 n'a pas besoin
-- de ce script.
--
-- Le script supprime les 16 questions désactivées (active = FALSE),
-- leurs cibles (supprimées automatiquement avec la question)
-- et les réponses déjà données à ces questions.
-- Les signalements eux-mêmes et les réponses aux questions actuelles ne changent pas.

BEGIN;

-- Réponses données aux questions retirées
DELETE FROM report_answers
WHERE question_code IN (
  SELECT code FROM report_questions WHERE active = FALSE
);

-- Ancienne copie des réponses dans reports.answers, au cas où il en reste
UPDATE reports
SET answers = answers - ARRAY(SELECT code FROM report_questions WHERE active = FALSE)::TEXT[]
WHERE answers ?| ARRAY(SELECT code FROM report_questions WHERE active = FALSE)::TEXT[];

-- Questions retirées (leurs cibles partent avec elles, ON DELETE CASCADE)
DELETE FROM report_questions
WHERE active = FALSE;

COMMIT;
