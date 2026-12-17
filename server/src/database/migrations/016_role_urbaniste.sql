-- Migration 016
-- Ajoute un rôle à chaque compte : citoyen (par défaut) ou urbaniste.
-- Seuls les comptes urbanistes peuvent ouvrir le site des urbanistes (dossier web/).
--
-- On ne peut pas devenir urbaniste depuis l'application. Pour donner l'accès
-- à quelqu'un, on change son rôle directement dans la base :
--
--   UPDATE users SET role = 'urbanist' WHERE email = 'adresse@exemple.com';

BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'citizen'
  CHECK (role IN ('citizen', 'urbanist'));

COMMIT;
