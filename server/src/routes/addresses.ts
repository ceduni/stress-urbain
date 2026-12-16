// Route de recherche d'adresses, sous /api/addresses.
// Elle sert à l'autocomplétion du lieu, dans la page de signalement. Elle cherche
// dans les 345 966 adresses de Montréal (table municipal_addresses) et, quand le
// texte ne commence pas par un numéro, dans les lieux nommés d'OpenStreetMap
// (table osm_places), pour trouver par exemple "CEPSUM" ou "Université de Montréal".

import { Router } from 'express'
import { z } from 'zod'

import { pool } from '../database/pool.js'
import { requireAuthentication } from '../middleware/requireAuthentication.js'

export const addressesRouter = Router()

// Paramètres attendus. q est le texte tapé (au moins 2 lettres),
// limit le nombre de propositions (6 par défaut, 8 maximum).
const addressSearchSchema = z.object({
  q: z
    .string()
    .trim()
    .min(2)
    .max(120),

  limit: z
    .coerce
    .number()
    .int()
    .min(1)
    .max(8)
    .optional()
    .default(6),
})

type PlaceRow = {
  id: string
  name: string
  kind_key: string
  kind_value: string
  address: string | null
  latitude: number
  longitude: number
}

// Nom affiché du type de lieu, sous le nom du lieu
const placeKindLabels: Record<string, string> = {
  university: 'Université',
  college: 'Cégep ou collège',
  school: 'École',
  kindergarten: 'Garderie',
  library: 'Bibliothèque',
  community_centre: 'Centre communautaire',
  arts_centre: 'Centre culturel',
  theatre: 'Théâtre',
  cinema: 'Cinéma',
  hospital: 'Hôpital',
  clinic: 'Clinique',
  townhall: 'Hôtel de ville ou mairie',
  courthouse: 'Palais de justice',
  police: 'Poste de police',
  fire_station: 'Caserne de pompiers',
  marketplace: 'Marché',
  bus_station: 'Gare d’autobus',
  social_facility: 'Service social',
  place_of_worship: 'Lieu de culte',
  conference_centre: 'Centre de congrès',
  events_venue: 'Salle d’événements',
  sports_centre: 'Centre sportif',
  stadium: 'Stade',
  park: 'Parc',
  playground: 'Aire de jeux',
  ice_rink: 'Patinoire',
  swimming_pool: 'Piscine',
  fitness_centre: 'Centre de conditionnement',
  garden: 'Jardin',
  nature_reserve: 'Réserve naturelle',
  sports_hall: 'Salle de sport',
  museum: 'Musée',
  attraction: 'Attraction',
  gallery: 'Galerie',
  viewpoint: 'Belvédère',
  zoo: 'Zoo',
  aquarium: 'Aquarium',
  mall: 'Centre commercial',
  department_store: 'Grand magasin',
  supermarket: 'Épicerie',
  subway_station: 'Station de métro',
  station: 'Gare',
  civic: 'Édifice public',
  public: 'Édifice public',
}

// Mots du type de lieu, ajoutés au texte de recherche. Comme ça, "metro universite"
// trouve la station Université-de-Montréal, et "centre sportif" trouve le CEPSUM.
// Les mots sont déjà sans accents, comme le texte cherché.
const placeKindWords = `
  CASE kind_value
    WHEN 'subway_station' THEN 'station metro'
    WHEN 'station' THEN 'station gare train'
    WHEN 'bus_station' THEN 'gare autobus terminus bus'
    WHEN 'university' THEN 'universite campus'
    WHEN 'college' THEN 'cegep college'
    WHEN 'school' THEN 'ecole'
    WHEN 'kindergarten' THEN 'garderie cpe'
    WHEN 'library' THEN 'bibliotheque'
    WHEN 'community_centre' THEN 'centre communautaire'
    WHEN 'sports_centre' THEN 'centre sportif sport'
    WHEN 'stadium' THEN 'stade'
    WHEN 'ice_rink' THEN 'patinoire arena'
    WHEN 'swimming_pool' THEN 'piscine'
    WHEN 'park' THEN 'parc'
    WHEN 'playground' THEN 'parc jeux'
    WHEN 'hospital' THEN 'hopital'
    WHEN 'clinic' THEN 'clinique'
    WHEN 'museum' THEN 'musee'
    WHEN 'mall' THEN 'centre commercial'
    WHEN 'supermarket' THEN 'epicerie'
    WHEN 'townhall' THEN 'mairie hotel de ville'
    ELSE ''
  END
`

// Cherche les lieux nommés. Chaque mot tapé doit se trouver dans le nom, les
// autres noms ou le type du lieu, dans n'importe quel ordre.
// Si la table osm_places n'existe pas encore (import des lieux pas fait),
// on renvoie simplement une liste vide.
async function searchPlaces(normalizedQuery: string, limit: number) {
  const words = normalizedQuery.split(' ').filter((word) => word.length > 0)

  try {
    const result = await pool.query<PlaceRow>(
      `
        WITH searchable AS (
          SELECT
            osm_places.*,
            place_search_text(name, other_names) || ' ' || ${placeKindWords} AS search_text
          FROM osm_places
        )

        SELECT * FROM (
          -- Un seul résultat par nom, pour ne pas afficher dix bâtiments
          -- qui s'appellent tous "Université de Montréal"
          SELECT DISTINCT ON (LOWER(name))
            osm_type || osm_id::TEXT AS id,
            name,
            kind_key,
            kind_value,
            address,
            ST_Y(geom)::DOUBLE PRECISION AS latitude,
            ST_X(geom)::DOUBLE PRECISION AS longitude,
            WORD_SIMILARITY($1, search_text) AS score
          FROM searchable
          WHERE NOT EXISTS (
            SELECT 1
            FROM UNNEST($3::TEXT[]) AS word
            WHERE searchable.search_text NOT LIKE '%' || word || '%'
          )
          ORDER BY LOWER(name), (kind_key = 'building'), osm_type DESC
        ) AS places
        ORDER BY score DESC, LENGTH(name)
        LIMIT $2
      `,
      [normalizedQuery, limit, words],
    )

    return result.rows
  } catch (error) {
    // 42P01 = la table n'existe pas, 42883 = la fonction de la migration 014 manque
    const code = (error as { code?: string }).code
    if (code === '42P01' || code === '42883') {
      return []
    }
    throw error
  }
}

type AddressRow = {
  id: string
  address_label: string
  latitude: number
  longitude: number
}

// Met le texte dans la même forme que la colonne search_text de la base.
// On enlève les accents, on passe en minuscules et on garde juste lettres et chiffres.
// Comme ça, "Côte-des-Neiges" et "cote des neiges" donnent le même résultat.
function normalizeSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLocaleLowerCase('fr-CA')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// GET /api/addresses/search?q=...
// Renvoie les adresses qui ressemblent le plus au texte tapé, avec leur point GPS.
addressesRouter.get(
  '/search',
  requireAuthentication,
  async (request, response, next) => {
    try {
      const validation = addressSearchSchema.safeParse({
        q: request.query.q,
        limit: request.query.limit,
      })

      if (!validation.success) {
        return response.status(400).json({
          message:
            'Écrivez au moins deux caractères pour rechercher une adresse.',
        })
      }

      const { q, limit } = validation.data
      const normalizedQuery = normalizeSearchText(q)

      // Si le texte commence par un numéro, on le sépare du nom de rue.
      // Par exemple "3200 rue jean" donne le numéro 3200 et la rue "rue jean".
      const civicMatch = normalizedQuery.match(
        /^(\d+)(?:\s+|$)(.*)$/,
      )

      const civicNumber = civicMatch
        ? Number(civicMatch[1])
        : null

      const streetQuery =
        civicMatch?.[2]?.trim() ?? normalizedQuery

      let result

      // Cas avec numéro. On garde les adresses dont l'intervalle de numéros contient
      // ce numéro, en mettant d'abord le numéro exact puis la rue la plus ressemblante.
      if (civicNumber !== null) {
        result = await pool.query<AddressRow>(
          `
            SELECT
              id::TEXT,
              address_label,
              ST_Y(location::geometry)::DOUBLE PRECISION
                AS latitude,
              ST_X(location::geometry)::DOUBLE PRECISION
                AS longitude

            FROM municipal_addresses

            WHERE $1 >= civic_from
              AND $1 <= COALESCE(civic_to, civic_from)
              AND (
                $2 = ''
                OR search_text ILIKE '%' || $2 || '%'
              )

            ORDER BY
              CASE
                WHEN civic_from = $1 THEN 0
                ELSE 1
              END,

              CASE
                WHEN $2 = '' THEN 0
                ELSE WORD_SIMILARITY($2, search_text)
              END DESC,

              LENGTH(address_label),
              address_label

            LIMIT $3
          `,
          [civicNumber, streetQuery, limit],
        )
      // Cas sans numéro. On cherche seulement sur le nom de rue.
      } else {
        result = await pool.query<AddressRow>(
          `
            SELECT
              id::TEXT,
              address_label,
              ST_Y(location::geometry)::DOUBLE PRECISION
                AS latitude,
              ST_X(location::geometry)::DOUBLE PRECISION
                AS longitude

            FROM municipal_addresses

            WHERE search_text ILIKE '%' || $1 || '%'

            ORDER BY
              WORD_SIMILARITY($1, search_text) DESC,
              LENGTH(address_label),
              address_label

            LIMIT $2
          `,
          [normalizedQuery, limit],
        )
      }

      // Sans numéro, on cherche aussi les lieux nommés. Ils passent en premier,
      // puis on complète avec les adresses jusqu'au nombre demandé.
      const places =
        civicNumber === null ? await searchPlaces(normalizedQuery, Math.min(4, limit)) : []

      const placeSuggestions = places.map((place) => ({
        id: `place-${place.id}`,
        kind: 'place' as const,
        label: place.name,
        detail: [placeKindLabels[place.kind_value] ?? 'Lieu', place.address]
          .filter(Boolean)
          .join(', '),
        latitude: place.latitude,
        longitude: place.longitude,
      }))

      const addressSuggestions = result.rows
        .slice(0, Math.max(limit - placeSuggestions.length, 2))
        .map((address) => ({
          id: address.id,
          kind: 'address' as const,
          label: address.address_label,
          detail: null,
          latitude: address.latitude,
          longitude: address.longitude,
        }))

      const suggestions = [...placeSuggestions, ...addressSuggestions]

      return response.json({
        query: q,
        suggestions,
      })
    } catch (error) {
      next(error)
    }
  },
)