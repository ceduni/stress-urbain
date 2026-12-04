BEGIN;

-- Conserver l’ancienne fonction de classification OSM.
-- Elle reste responsable de reconnaître les écoles, parcs,
-- stations, pistes cyclables, etc.
DO $$
BEGIN
  IF TO_REGPROCEDURE(
    'public.detect_zone_contexts_scored(double precision,double precision,double precision)'
  ) IS NULL THEN

    IF TO_REGPROCEDURE(
      'public.detect_zone_contexts(double precision,double precision,double precision)'
    ) IS NULL THEN
      RAISE EXCEPTION
        'La fonction detect_zone_contexts est introuvable.';
    END IF;

    EXECUTE
      'ALTER FUNCTION public.detect_zone_contexts(
        double precision,
        double precision,
        double precision
      ) RENAME TO detect_zone_contexts_scored';
  END IF;
END
$$;

-- Nouvelle fonction publique :
-- rayon de 10 à 20 mètres et classement par distance uniquement.
CREATE OR REPLACE FUNCTION public.detect_zone_contexts(
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_radius_m DOUBLE PRECISION DEFAULT 20
)
RETURNS TABLE (
  context_rank INTEGER,
  zone_code TEXT,
  zone_name TEXT,
  context_subtype TEXT,
  is_primary BOOLEAN,
  osm_element_type TEXT,
  osm_id BIGINT,
  osm_key TEXT,
  osm_value TEXT,
  feature_name TEXT,
  distance_m NUMERIC,
  match_score NUMERIC,
  osm_tags JSONB
)
LANGUAGE SQL
STABLE
PARALLEL SAFE
AS $$
  WITH detected_contexts AS (
    SELECT *
    FROM public.detect_zone_contexts_scored(
      p_latitude,
      p_longitude,

      LEAST(
        GREATEST(
          COALESCE(p_radius_m, 20),
          10
        ),
        20
      )
    )
  ),

  distance_ranked_contexts AS (
    SELECT
      detected.*,

      ROW_NUMBER() OVER (
        ORDER BY
          detected.distance_m ASC,
          detected.zone_code ASC,
          detected.context_subtype ASC,
          detected.osm_id ASC
      ) AS distance_rank

    FROM detected_contexts AS detected
  )

  SELECT
    ranked.distance_rank::INTEGER AS context_rank,
    ranked.zone_code,
    ranked.zone_name,
    ranked.context_subtype,

    (
      ranked.distance_rank = 1
    ) AS is_primary,

    ranked.osm_element_type,
    ranked.osm_id,
    ranked.osm_key,
    ranked.osm_value,
    ranked.feature_name,
    ranked.distance_m,

    -- Conservé uniquement pour la compatibilité technique
    -- avec le type de retour existant. Il n’est plus utilisé.
    NULL::NUMERIC AS match_score,

    ranked.osm_tags

  FROM distance_ranked_contexts AS ranked

  ORDER BY ranked.distance_rank;
$$;

COMMIT;