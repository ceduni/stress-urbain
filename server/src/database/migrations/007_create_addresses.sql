BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE municipal_addresses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  source_id BIGINT NOT NULL UNIQUE,

  civic_from INTEGER,
  civic_to INTEGER,

  annotation_text TEXT,
  street_specific TEXT,
  street_generic TEXT,
  street_link TEXT,
  street_orientation TEXT,

  address_label TEXT NOT NULL,
  search_text TEXT NOT NULL,

  location GEOGRAPHY(POINT, 4326) NOT NULL,

  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX municipal_addresses_location_gix
ON municipal_addresses
USING GIST (location);

CREATE INDEX municipal_addresses_search_gin
ON municipal_addresses
USING GIN (search_text gin_trgm_ops);

CREATE INDEX municipal_addresses_civic_idx
ON municipal_addresses (civic_from, civic_to);

COMMIT;