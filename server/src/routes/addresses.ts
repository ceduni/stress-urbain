// Route de recherche d'adresses, sous /api/addresses.
// Elle sert à l'autocomplétion de l'étape 1 du signalement. Elle cherche dans
// les 345 966 adresses de Montréal importées dans la table municipal_addresses.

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

      const suggestions = result.rows.map((address) => ({
        id: address.id,
        label: address.address_label,
        latitude: address.latitude,
        longitude: address.longitude,
      }))

      return response.json({
        query: q,
        suggestions,
      })
    } catch (error) {
      next(error)
    }
  },
)