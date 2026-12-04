BEGIN;

ALTER TABLE report_zone_contexts
ADD COLUMN IF NOT EXISTS context_subtype VARCHAR(30)
NOT NULL DEFAULT 'all'
CHECK (
  context_subtype IN ('all', 'bus', 'metro_rail')
);

CREATE INDEX IF NOT EXISTS osm_zone_features_geom_gix
ON osm_zone_features
USING GIST (geom);

CREATE INDEX IF NOT EXISTS osm_zone_features_amenity_idx
ON osm_zone_features (amenity);

CREATE INDEX IF NOT EXISTS osm_zone_features_highway_idx
ON osm_zone_features (highway);

CREATE INDEX IF NOT EXISTS osm_zone_features_transport_idx
ON osm_zone_features (public_transport);

CREATE INDEX IF NOT EXISTS osm_zone_features_railway_idx
ON osm_zone_features (railway);

CREATE INDEX IF NOT EXISTS osm_zone_features_leisure_idx
ON osm_zone_features (leisure);

CREATE OR REPLACE FUNCTION detect_zone_contexts(
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_radius_m DOUBLE PRECISION DEFAULT 120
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
  WITH parameters AS (
    SELECT
      ST_SetSRID(
        ST_MakePoint(p_longitude, p_latitude),
        4326
      )::GEOGRAPHY AS selected_location,

      LEAST(
        GREATEST(p_radius_m, 10),
        300
      ) AS radius_m
  ),

  nearby_features AS (
    SELECT
      feature.*,

      ST_Distance(
        feature.geom::GEOGRAPHY,
        parameters.selected_location
      ) AS calculated_distance_m

    FROM osm_zone_features AS feature
    CROSS JOIN parameters

    WHERE ST_DWithin(
      feature.geom::GEOGRAPHY,
      parameters.selected_location,
      parameters.radius_m
    )
  ),

  classified_features AS (
    SELECT
      nearby.*,
      classification.zone_code,
      classification.context_subtype,
      classification.matched_key,
      classification.matched_value,
      classification.base_score

    FROM nearby_features AS nearby

    CROSS JOIN LATERAL (
      -- École
      SELECT
        'school'::TEXT,
        'all'::TEXT,
        'amenity'::TEXT,
        nearby.amenity::TEXT,
        0.85::NUMERIC

      WHERE nearby.amenity = 'school'

      UNION ALL

      -- Garderie
      SELECT
        'daycare',
        'all',
        CASE
          WHEN nearby.amenity IN (
            'kindergarten',
            'childcare'
          )
          THEN 'amenity'
          ELSE 'childcare'
        END,
        COALESCE(
          nearby.amenity,
          nearby.childcare
        ),
        0.84

      WHERE
        nearby.amenity IN (
          'kindergarten',
          'childcare'
        )
        OR (
          nearby.childcare IS NOT NULL
          AND nearby.childcare <> 'no'
        )

      UNION ALL

      -- Résidence pour aînés ou CHSLD
      SELECT
        'senior_residence',
        'all',
        CASE
          WHEN nearby.amenity = 'nursing_home'
          THEN 'amenity'
          ELSE 'social_facility'
        END,
        COALESCE(
          nearby.social_facility,
          nearby.amenity
        ),
        0.83

      WHERE
        nearby.amenity = 'nursing_home'

        OR (
          nearby.amenity = 'social_facility'
          AND nearby.social_facility_for
            ~* '(senior|elderly|aged)'
        )

        OR (
          nearby.amenity = 'social_facility'
          AND nearby.social_facility = 'nursing_home'
          AND (
            nearby.social_facility_for IS NULL
            OR nearby.social_facility_for = ''
            OR nearby.social_facility_for
              ~* '(senior|elderly|aged)'
          )
        )

      UNION ALL

      -- Hôpital ou clinique
      SELECT
        'health_facility',
        'all',
        CASE
          WHEN nearby.amenity IN (
            'hospital',
            'clinic',
            'doctors'
          )
          THEN 'amenity'
          ELSE 'healthcare'
        END,
        COALESCE(
          nearby.amenity,
          nearby.healthcare
        ),
        0.82

      WHERE
        nearby.amenity IN (
          'hospital',
          'clinic',
          'doctors'
        )
        OR nearby.healthcare IN (
          'hospital',
          'clinic',
          'doctor',
          'doctors'
        )

      UNION ALL

      -- Métro ou gare
      SELECT
        'transit_station',
        'metro_rail',
        CASE
          WHEN nearby.railway IS NOT NULL
          THEN 'railway'
          ELSE 'public_transport'
        END,
        COALESCE(
          nearby.railway,
          nearby.public_transport
        ),
        0.80

      WHERE
        nearby.railway IN (
          'station',
          'halt',
          'subway_entrance',
          'platform',
          'tram_stop'
        )

        OR nearby.tags ->> 'station' = 'subway'
        OR nearby.tags ->> 'subway' = 'yes'
        OR nearby.tags ->> 'train' = 'yes'

      UNION ALL

      -- Arrêt ou station d’autobus
      SELECT
        'transit_station',
        'bus',
        CASE
          WHEN nearby.highway = 'bus_stop'
          THEN 'highway'
          WHEN nearby.amenity = 'bus_station'
          THEN 'amenity'
          ELSE 'public_transport'
        END,
        COALESCE(
          nearby.highway,
          nearby.amenity,
          nearby.public_transport
        ),
        0.79

      WHERE
        nearby.highway = 'bus_stop'
        OR nearby.amenity = 'bus_station'
        OR nearby.tags ->> 'bus' = 'yes'

      UNION ALL

      -- Transport générique
      SELECT
        'transit_station',
        'all',
        'public_transport',
        nearby.public_transport,
        0.77

      WHERE
        nearby.public_transport IN (
          'station',
          'platform',
          'stop_position'
        )

        AND nearby.highway IS DISTINCT FROM 'bus_stop'
        AND nearby.amenity IS DISTINCT FROM 'bus_station'
        AND nearby.railway IS NULL
        AND COALESCE(
          nearby.tags ->> 'bus',
          'no'
        ) <> 'yes'
        AND COALESCE(
          nearby.tags ->> 'train',
          'no'
        ) <> 'yes'
        AND COALESCE(
          nearby.tags ->> 'subway',
          'no'
        ) <> 'yes'

      UNION ALL

      -- Parc ou aire de jeux
      SELECT
        'park',
        'all',
        'leisure',
        nearby.leisure,
        0.75

      WHERE nearby.leisure IN (
        'park',
        'playground'
      )

      UNION ALL

      -- Piste ou aménagement cyclable
      SELECT
        'bike_path',
        'all',
        CASE
          WHEN nearby.highway = 'cycleway'
          THEN 'highway'
          ELSE 'cycleway'
        END,
        CASE
          WHEN nearby.highway = 'cycleway'
          THEN nearby.highway
          ELSE COALESCE(
            nearby.cycleway,
            nearby.tags ->> 'cycleway:left',
            nearby.tags ->> 'cycleway:right',
            nearby.tags ->> 'cycleway:both'
          )
        END,
        0.70

      WHERE
        nearby.highway = 'cycleway'

        OR (
          nearby.cycleway IS NOT NULL
          AND nearby.cycleway NOT IN (
            'no',
            'none',
            'separate'
          )
        )

        OR (
          nearby.tags ? 'cycleway:left'
          AND nearby.tags ->> 'cycleway:left'
            NOT IN ('no', 'none', 'separate')
        )

        OR (
          nearby.tags ? 'cycleway:right'
          AND nearby.tags ->> 'cycleway:right'
            NOT IN ('no', 'none', 'separate')
        )

        OR (
          nearby.tags ? 'cycleway:both'
          AND nearby.tags ->> 'cycleway:both'
            NOT IN ('no', 'none', 'separate')
        )

      UNION ALL

      -- Rue résidentielle
      SELECT
        'residential_street',
        'all',
        'highway',
        nearby.highway,
        0.55

      WHERE nearby.highway IN (
        'residential',
        'living_street'
      )
    ) AS classification(
      zone_code,
      context_subtype,
      matched_key,
      matched_value,
      base_score
    )
  ),

  one_feature_per_context AS (
    SELECT
      classified.*,

      ROW_NUMBER() OVER (
        PARTITION BY
          classified.zone_code,
          classified.context_subtype

        ORDER BY
          classified.base_score DESC,
          classified.calculated_distance_m ASC,
          classified.osm_id ASC
      ) AS feature_rank

    FROM classified_features AS classified
  ),

  scored_contexts AS (
    SELECT
      selected.*,
      zone.name AS detected_zone_name,

      LEAST(
        1.0,

        selected.base_score
        + (
          GREATEST(
            0,
            1 - (
              selected.calculated_distance_m
              / parameters.radius_m
            )
          ) * 0.15
        )
      ) AS calculated_match_score

    FROM one_feature_per_context AS selected

    JOIN zone_types AS zone
      ON zone.code = selected.zone_code

    CROSS JOIN parameters

    WHERE selected.feature_rank = 1
  ),

  ranked_contexts AS (
    SELECT
      scored.*,

      ROW_NUMBER() OVER (
        ORDER BY
          scored.calculated_match_score DESC,
          scored.calculated_distance_m ASC,
          scored.zone_code ASC
      ) AS calculated_context_rank

    FROM scored_contexts AS scored
  )

  SELECT
    ranked.calculated_context_rank::INTEGER,
    ranked.zone_code::TEXT,
    ranked.detected_zone_name::TEXT,
    ranked.context_subtype::TEXT,

    (
      ranked.calculated_context_rank = 1
    ) AS is_primary,

    CASE ranked.osm_type
      WHEN 'N' THEN 'node'
      WHEN 'W' THEN 'way'
      WHEN 'R' THEN 'relation'
      ELSE 'derived'
    END AS osm_element_type,

    ranked.osm_id,
    ranked.matched_key::TEXT,
    ranked.matched_value::TEXT,
    ranked.name::TEXT,

    ROUND(
      ranked.calculated_distance_m::NUMERIC,
      2
    ) AS distance_m,

    ROUND(
      ranked.calculated_match_score::NUMERIC,
      4
    ) AS match_score,

    ranked.tags AS osm_tags

  FROM ranked_contexts AS ranked

  ORDER BY ranked.calculated_context_rank;
$$;

ANALYZE osm_zone_features;

COMMIT;