-- Migration 014
-- Recherche des lieux par leur nom (CEPSUM, Université de Montréal, un lycée...).
--
-- À lancer APRÈS l'import des lieux avec osm2pgsql et le script osm/places.lua,
-- qui crée la table osm_places. Si on refait cet import, il faut relancer
-- cette migration, car osm2pgsql recrée la table sans l'index.

BEGIN;

-- Pour enlever les accents ("Édouard" devient "edouard")
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- unaccent ne peut pas servir dans un index tel quel. Cette petite fonction
-- dit à PostgreSQL que le résultat est toujours le même pour un même texte.
CREATE OR REPLACE FUNCTION civalert_unaccent(value TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
PARALLEL SAFE
STRICT
AS $$
  SELECT public.unaccent('public.unaccent'::REGDICTIONARY, value)
$$;

-- Texte de recherche d'un lieu, dans la même forme que la recherche d'adresses
-- du serveur : sans accents, en minuscules, seulement lettres et chiffres.
-- On y met le nom et les autres noms (nom court comme CEPSUM, nom anglais...).
CREATE OR REPLACE FUNCTION place_search_text(name TEXT, other_names TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT TRIM(REGEXP_REPLACE(
    LOWER(public.civalert_unaccent(COALESCE(name, '') || ' ' || COALESCE(other_names, ''))),
    '[^a-z0-9]+', ' ', 'g'
  ))
$$;

-- Index qui rend la recherche rapide, même avec des milliers de lieux
CREATE INDEX IF NOT EXISTS osm_places_search_idx
ON osm_places
USING GIN (place_search_text(name, other_names) gin_trgm_ops);

COMMIT;
