-- Migration 013
-- Signalements "moi aussi".
--
-- Quand une personne vit le même problème qu'un signalement déjà fait tout près,
-- elle peut le rejoindre au lieu d'en créer un nouveau. Elle répond seulement aux
-- questions sur son ressenti, et son signalement garde le lien vers le premier.
-- Le premier signalement et ceux qui le rejoignent forment un groupe, affiché
-- comme une seule bulle sur la carte.

BEGIN;

-- Signalement rejoint. Vide pour un signalement normal.
-- On pointe toujours vers le premier signalement du groupe, jamais vers un autre "moi aussi".
ALTER TABLE reports
ADD COLUMN IF NOT EXISTS joined_report_id BIGINT
  REFERENCES reports(id)
  ON DELETE SET NULL;

-- Pour retrouver vite tous les signalements qui en rejoignent un autre
CREATE INDEX IF NOT EXISTS reports_joined_report_idx
ON reports (joined_report_id);

COMMIT;
