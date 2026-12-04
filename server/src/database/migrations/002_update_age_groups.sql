-- Deuxième migration des comptes utilisateurs.
-- Elle remplace les anciennes tranches d’âge
-- par les quatre tranches retenues dans l’interface.

-- Suppression de l’ancienne contrainte.
ALTER TABLE users
DROP CONSTRAINT IF EXISTS users_age_group_check;

-- Création de la nouvelle liste de valeurs autorisées.
ALTER TABLE users
ADD CONSTRAINT users_age_group_check
CHECK (
  age_group IN (
    '18_24',
    '25_44',
    '45_64',
    '65_plus'
  )
);