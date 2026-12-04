-- Première migration liée aux comptes utilisateurs.
-- Elle crée la table qui conserve les informations
-- personnelles et le hash du mot de passe.

CREATE TABLE IF NOT EXISTS users (
  -- Identifiant généré automatiquement.
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- Nom affiché dans l’application.
  full_name VARCHAR(120) NOT NULL,

  -- Le courriel doit être unique pour empêcher
  -- la création de plusieurs comptes identiques.
  email VARCHAR(254) NOT NULL UNIQUE,

  -- Contient uniquement le hash bcrypt du mot de passe.
  password_hash TEXT NOT NULL,

  -- Tranche d’âge avec les valeurs acceptées initialement.
  age_group VARCHAR(30) NOT NULL CHECK (
    age_group IN (
      'moins_de_18',
      '18_24',
      '25_34',
      '35_44',
      '45_54',
      '55_64',
      '65_plus',
      'non_precise'
    )
  ),

  -- Dates de création et de dernière modification.
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);