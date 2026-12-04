// Script qui importe toutes les adresses de Montréal dans la table municipal_addresses.
// On le lance une seule fois à la main, depuis le dossier server (voir le README),
// avec la commande npx tsx src/scripts/importAddresses.ts
// Le CSV de la Ville renvoyait une erreur 403, alors on passe par l'API CKAN
// du portail de données ouvertes, avec la fonction datastore_search.

import 'dotenv/config'

import { pool } from '../database/pool.js'

// Identifiant du jeu "Adresse ponctuelle" sur le portail, trouvé avec package_show
const resourceId =
  'fed5fd02-5535-458e-b13f-66e7a31a6d78'

const apiUrl =
  'https://donnees.montreal.ca/api/3/action/datastore_search'

// On demande les adresses par paquets de 10 000 pour ne pas surcharger le serveur
const batchSize = 10_000

// Une adresse telle que l'API de la Ville la renvoie. Tout arrive en texte.
type AddressRecord = {
  _id: number
  ID_ADRESSE: string | null
  TEXTE: string | null
  SPECIFIQUE: string | null
  ORIENTATION: string | null
  LIEN: string | null
  GENERIQUE: string | null
  ADDR_DE: string | null
  ADDR_A: string | null
  LONGITUDE: string | null
  LATITUDE: string | null
}

type DataStoreResponse = {
  success: boolean

  result: {
    total: number
    records: AddressRecord[]
  }
}

// Petite pause, utilisée entre deux appels et avant de réessayer
function wait(milliseconds: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds)
  })
}

// Télécharge un paquet d'adresses à partir de la position offset.
// Si l'appel échoue, on réessaie jusqu'à 3 fois en attendant un peu plus à chaque fois.
async function fetchAddressPage(
  offset: number,
  attempt = 1,
): Promise<DataStoreResponse['result']> {
  try {
    const url = new URL(apiUrl)

    url.searchParams.set('resource_id', resourceId)
    url.searchParams.set('limit', String(batchSize))
    url.searchParams.set('offset', String(offset))

    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent':
          'CivAlert university project - Montreal',
      },

      signal: AbortSignal.timeout(60_000),
    })

    if (!response.ok) {
      throw new Error(
        `Le serveur a répondu avec le statut ${response.status}.`,
      )
    }

    const data = (await response.json()) as DataStoreResponse

    if (!data.success) {
      throw new Error(
        'Le catalogue n’a pas retourné les adresses.',
      )
    }

    return data.result
  } catch (error) {
    if (attempt < 3) {
      console.warn(
        `Échec du lot à partir de ${offset}. Nouvelle tentative ${attempt + 1}/3…`,
      )

      await wait(attempt * 1_000)

      return fetchAddressPage(offset, attempt + 1)
    }

    throw error
  }
}

// Enregistre un paquet d'adresses dans la base, en une seule requête SQL.
// La requête nettoie les champs et construit le libellé affiché,
// par exemple "3200, rue Jean-Béraud, Montréal", le texte de recherche
// sans accents, et le point GPS pour PostGIS.
// ON CONFLICT met à jour une adresse déjà présente au lieu de créer un doublon.
async function insertAddressBatch(
  records: AddressRecord[],
) {
  await pool.query(
    `
      -- 1. On lit le JSON envoyé comme si c'était une table
      WITH source_data AS (
        SELECT *
        FROM JSONB_TO_RECORDSET($1::JSONB) AS source (
          "_id" INTEGER,
          "ID_ADRESSE" TEXT,
          "TEXTE" TEXT,
          "SPECIFIQUE" TEXT,
          "ORIENTATION" TEXT,
          "LIEN" TEXT,
          "GENERIQUE" TEXT,
          "ADDR_DE" TEXT,
          "ADDR_A" TEXT,
          "LONGITUDE" TEXT,
          "LATITUDE" TEXT
        )
      ),

      -- 2. On convertit les types et on enlève les adresses sans coordonnées
      prepared_data AS (
        SELECT
          NULLIF("ID_ADRESSE", '')::BIGINT
            AS source_id,

          NULLIF("ADDR_DE", '')::INTEGER
            AS civic_from,

          NULLIF("ADDR_A", '')::INTEGER
            AS civic_to,

          NULLIF(BTRIM("TEXTE"), '')
            AS annotation_text,

          NULLIF(BTRIM("SPECIFIQUE"), '')
            AS street_specific,

          NULLIF(BTRIM("GENERIQUE"), '')
            AS street_generic,

          NULLIF(BTRIM("LIEN"), '')
            AS street_link,

          NULLIF(
            NULLIF(BTRIM("ORIENTATION"), ''),
            'X'
          ) AS street_orientation,

          NULLIF("LONGITUDE", '')::DOUBLE PRECISION
            AS longitude,

          NULLIF("LATITUDE", '')::DOUBLE PRECISION
            AS latitude

        FROM source_data

        WHERE NULLIF("ID_ADRESSE", '') IS NOT NULL
          AND NULLIF("LONGITUDE", '') IS NOT NULL
          AND NULLIF("LATITUDE", '') IS NOT NULL
      ),

      -- 3. On prépare le numéro (ou l'intervalle) et le nom complet de la rue
      formatted_data AS (
        SELECT
          prepared_data.*,

          CASE
            WHEN civic_from IS NOT NULL
              AND civic_to IS NOT NULL
              AND civic_from <> civic_to
            THEN civic_from || '–' || civic_to

            ELSE COALESCE(
              civic_from::TEXT,
              annotation_text
            )
          END AS civic_label,

          BTRIM(
            CONCAT_WS(
              ' ',
              street_generic,
              street_link,
              street_specific,
              street_orientation
            )
          ) AS street_label

        FROM prepared_data
      )

      -- 4. On insère dans la table finale
      INSERT INTO municipal_addresses (
        source_id,
        civic_from,
        civic_to,
        annotation_text,
        street_specific,
        street_generic,
        street_link,
        street_orientation,
        address_label,
        search_text,
        location
      )

      SELECT
        source_id,
        civic_from,
        civic_to,
        annotation_text,
        street_specific,
        street_generic,
        street_link,
        street_orientation,

        CONCAT_WS(
          ', ',
          civic_label,
          street_label,
          'Montréal'
        ) AS address_label,

        LOWER(
          UNACCENT(
            CONCAT_WS(
              ' ',
              civic_from,
              civic_to,
              annotation_text,
              street_specific,
              street_generic,
              street_link,
              street_orientation,
              street_label,
              'Montréal'
            )
          )
        ) AS search_text,

        ST_SetSRID(
          ST_MakePoint(longitude, latitude),
          4326
        )::GEOGRAPHY AS location

      FROM formatted_data

      ON CONFLICT (source_id)
      DO UPDATE SET
        civic_from = EXCLUDED.civic_from,
        civic_to = EXCLUDED.civic_to,
        annotation_text = EXCLUDED.annotation_text,
        street_specific = EXCLUDED.street_specific,
        street_generic = EXCLUDED.street_generic,
        street_link = EXCLUDED.street_link,
        street_orientation =
          EXCLUDED.street_orientation,
        address_label = EXCLUDED.address_label,
        search_text = EXCLUDED.search_text,
        location = EXCLUDED.location,
        imported_at = NOW()
    `,
    [JSON.stringify(records)],
  )
}

// Fonction principale. On vide la table, puis on télécharge et on enregistre
// les adresses paquet par paquet jusqu'à la fin, en affichant la progression.
async function importAddresses() {
  console.log(
    'Début de l’import des adresses de Montréal…',
  )

  await pool.query('TRUNCATE municipal_addresses')

  let offset = 0
  let total = Number.POSITIVE_INFINITY

  while (offset < total) {
    const page = await fetchAddressPage(offset)

    total = page.total

    if (page.records.length === 0) {
      break
    }

    await insertAddressBatch(page.records)

    offset += page.records.length

    const percentage = Math.min(
      100,
      (offset / total) * 100,
    )

    console.log(
      `${offset.toLocaleString('fr-CA')} / ${total.toLocaleString('fr-CA')} adresses (${percentage.toFixed(1)} %)`,
    )

    await wait(200)
  }

  // Met à jour les statistiques de PostgreSQL pour que les recherches restent rapides
  await pool.query('ANALYZE municipal_addresses')

  const result = await pool.query<{ count: string }>(
    `
      SELECT COUNT(*)::TEXT AS count
      FROM municipal_addresses
    `,
  )

  console.log(
    `${result.rows[0]?.count ?? '0'} adresses importées avec succès.`,
  )
}

void importAddresses()
  .catch((error) => {
    console.error(
      'Échec de l’import des adresses :',
      error,
    )

    process.exitCode = 1
  })
  .finally(async () => {
    await pool.end()
  })