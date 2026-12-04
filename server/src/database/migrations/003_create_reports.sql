BEGIN;

CREATE TABLE zone_types (
  code VARCHAR(50) PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  display_order SMALLINT NOT NULL
);

INSERT INTO zone_types (code, name, display_order)
VALUES
  ('school', 'École', 1),
  ('daycare', 'Garderie', 2),
  ('transit_station', 'Station de transport', 3),
  ('bike_path', 'Piste cyclable', 4),
  ('residential_street', 'Rue résidentielle', 5),
  ('health_facility', 'Hôpital ou clinique', 6),
  ('park', 'Parc ou aire de jeux', 7),
  ('senior_residence', 'Résidence pour aînés ou CHSLD', 8)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE problem_categories (
  code VARCHAR(80) PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  user_id BIGINT
    REFERENCES users(id)
    ON DELETE SET NULL,

  category_code VARCHAR(80) NOT NULL
    REFERENCES problem_categories(code)
    ON DELETE RESTRICT,

  stress_level SMALLINT NOT NULL CHECK (
    stress_level BETWEEN 1 AND 5
  ),

  description TEXT CHECK (
    description IS NULL OR CHAR_LENGTH(description) <= 2000
  ),

  occurred_at TIMESTAMPTZ,

  location GEOGRAPHY(POINT, 4326) NOT NULL,

  location_accuracy_m NUMERIC(9, 2) CHECK (
    location_accuracy_m IS NULL
    OR location_accuracy_m >= 0
  ),

  location_source VARCHAR(20) NOT NULL CHECK (
    location_source IN ('geolocation', 'manual')
  ),

  status VARCHAR(20) NOT NULL DEFAULT 'new' CHECK (
    status IN ('new', 'in_progress', 'resolved', 'rejected')
  ),

  answers JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (
    JSONB_TYPEOF(answers) = 'object'
  ),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE report_zone_contexts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  report_id BIGINT NOT NULL
    REFERENCES reports(id)
    ON DELETE CASCADE,

  zone_code VARCHAR(50) NOT NULL
    REFERENCES zone_types(code)
    ON DELETE RESTRICT,

  is_primary BOOLEAN NOT NULL DEFAULT FALSE,

  osm_element_type VARCHAR(20) CHECK (
    osm_element_type IS NULL
    OR osm_element_type IN (
      'node',
      'way',
      'relation',
      'derived'
    )
  ),

  osm_id BIGINT,
  osm_key VARCHAR(80),
  osm_value VARCHAR(120),
  feature_name TEXT,

  distance_m NUMERIC(9, 2) CHECK (
    distance_m IS NULL OR distance_m >= 0
  ),

  match_score NUMERIC(5, 4) CHECK (
    match_score IS NULL
    OR match_score BETWEEN 0 AND 1
  ),

  osm_tags JSONB NOT NULL DEFAULT '{}'::JSONB CHECK (
    JSONB_TYPEOF(osm_tags) = 'object'
  ),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX reports_location_gix
ON reports
USING GIST (location);

CREATE INDEX reports_user_created_idx
ON reports (user_id, created_at DESC);

CREATE INDEX reports_category_created_idx
ON reports (category_code, created_at DESC);

CREATE INDEX reports_status_created_idx
ON reports (status, created_at DESC);

CREATE INDEX report_zone_contexts_report_idx
ON report_zone_contexts (report_id);

CREATE INDEX report_zone_contexts_zone_idx
ON report_zone_contexts (zone_code);

CREATE UNIQUE INDEX one_primary_zone_per_report_idx
ON report_zone_contexts (report_id)
WHERE is_primary = TRUE;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reports_set_updated_at
ON reports;

CREATE TRIGGER reports_set_updated_at
BEFORE UPDATE ON reports
FOR EACH ROW
EXECUTE FUNCTION set_updated_at();

COMMIT;