BEGIN;

-- Corriger « avenue 1re » en « 1re avenue ».
-- Cette correction concerne seulement les avenues numérotées.
UPDATE municipal_addresses
SET address_label = CONCAT_WS(
  ', ',

  CASE
    WHEN civic_to IS NOT NULL
      AND civic_to <> civic_from
    THEN civic_from::TEXT || '–' || civic_to::TEXT
    ELSE civic_from::TEXT
  END,

  CONCAT_WS(
    ' ',
    street_specific,
    street_generic
  ),

  'Montréal'
)
WHERE LOWER(UNACCENT(COALESCE(street_generic, ''))) = 'avenue'
  AND LOWER(UNACCENT(COALESCE(street_specific, '')))
      ~ '^[0-9]+(re|e)?$';

-- Créer une version normalisée utilisée pour les recherches.
-- Elle contient les deux ordres possibles :
-- « boulevard René-Lévesque » et « René-Lévesque boulevard ».
UPDATE municipal_addresses
SET search_text = TRIM(
  REGEXP_REPLACE(
    LOWER(
      UNACCENT(
        CONCAT_WS(
          ' ',
          civic_from::TEXT,
          civic_to::TEXT,
          street_generic,
          street_specific,
          street_specific,
          street_generic,
          street_link,
          street_orientation,
          'Montréal'
        )
      )
    ),
    '[^[:alnum:]]+',
    ' ',
    'g'
  )
);

ANALYZE municipal_addresses;

COMMIT;