// Routes des zones, sous /api/zones.
// Elles servent à l'étape 2 et 3 du signalement. On détecte les zones autour
// du point choisi (école, station, parc...), puis on donne les catégories de
// problèmes possibles pour la zone choisie.

import { Router } from 'express'
import { z } from 'zod'

import { pool } from '../database/pool.js'
import { requireAuthentication } from '../middleware/requireAuthentication.js'

export const zonesRouter = Router()

// Ce qu'on attend dans le corps de POST /detect. Zod refuse tout le reste.
// Le rayon de recherche est entre 10 et 20 mètres, 20 par défaut.
const detectZonesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),

  radiusM: z
    .number()
    .min(10)
    .max(20)
    .optional()
    .default(20),
})

// Paramètres de GET /:zoneCode/categories. La zone doit être une des 8 connues.
// Le sous-type sert pour les stations, bus ou métro.
const categoryParametersSchema = z.object({
  zoneCode: z.enum([
    'school',
    'daycare',
    'transit_station',
    'bike_path',
    'residential_street',
    'health_facility',
    'park',
    'senior_residence',
  ]),

  subtype: z
    .enum(['all', 'bus', 'metro_rail'])
    .optional()
    .default('all'),
})

// Une ligne renvoyée par la fonction SQL detect_zone_contexts
type ZoneContextRow = {
  context_rank: number
  zone_code: string
  zone_name: string
  context_subtype: 'all' | 'bus' | 'metro_rail'
  is_primary: boolean
  osm_element_type: string
  osm_id: string
  osm_key: string
  osm_value: string
  feature_name: string | null
  distance_m: string
  match_score: string | null
  osm_tags: Record<string, string>
}

type CategoryRow = {
  code: string
  name: string
  description: string
  display_order: number
}

// Transforme une ligne SQL (noms en snake_case) en objet JSON propre pour l'app
function formatContext(context: ZoneContextRow) {
  return {
    rank: context.context_rank,
    zoneCode: context.zone_code,
    zoneName: context.zone_name,
    contextSubtype: context.context_subtype,
    isPrimary: context.is_primary,
    featureName: context.feature_name,
    distanceM: Number(context.distance_m),


    osm: {
      elementType: context.osm_element_type,
      id: context.osm_id,
      key: context.osm_key,
      value: context.osm_value,
      tags: context.osm_tags,
    },
  }
}

// POST /api/zones/detect
// Reçoit un point GPS et renvoie les zones trouvées autour, classées par distance.
// Tout le calcul est fait dans PostgreSQL avec PostGIS, sur les lieux OSM importés.
// La zone la plus proche est la principale, les autres sont des zones secondaires.
zonesRouter.post(
  '/detect',
  requireAuthentication,
  async (request, response, next) => {
    try {
      const validation = detectZonesSchema.safeParse(
        request.body,
      )

      if (!validation.success) {
        return response.status(400).json({
          message: 'Les coordonnées sont invalides.',
          errors: validation.error.flatten().fieldErrors,
        })
      }

      const {
        latitude,
        longitude,
        radiusM,
      } = validation.data

      const result = await pool.query<ZoneContextRow>(
        `
          SELECT *
          FROM detect_zone_contexts($1, $2, $3)
        `,
        [latitude, longitude, radiusM],
      )

      const contexts = result.rows.map(formatContext)

      return response.json({
        location: {
          latitude,
          longitude,
        },

        radiusM,
        detectionMethod: 'local_osm_postgis',

        primaryContext:
          contexts.find((context) => context.isPrimary) ??
          null,

        secondaryContexts: contexts.filter(
          (context) => !context.isPrimary,
        ),
      })
    } catch (error) {
      next(error)
    }
  },
)

// GET /api/zones/:zoneCode/categories
// Renvoie les catégories de problèmes possibles pour une zone, dans l'ordre d'affichage.
// Par exemple pour une école, on propose passage piéton, zone de débarquement...
zonesRouter.get(
  '/:zoneCode/categories',
  requireAuthentication,
  async (request, response, next) => {
    try {
      const validation =
        categoryParametersSchema.safeParse({
          zoneCode: request.params.zoneCode,
          subtype: request.query.subtype,
        })

      if (!validation.success) {
        return response.status(400).json({
          message: 'La zone demandée est invalide.',
        })
      }

      const { zoneCode, subtype } = validation.data

      const result = await pool.query<CategoryRow>(
        `
          SELECT DISTINCT ON (category.code)
            category.code,
            category.name,
            category.description,
            association.display_order

          FROM zone_problem_categories AS association

          JOIN problem_categories AS category
            ON category.code = association.category_code

          WHERE association.zone_code = $1
            AND category.active = TRUE
            AND (
              association.context_subtype = 'all'
              OR association.context_subtype = $2
            )

          ORDER BY
            category.code,
            association.display_order
        `,
        [zoneCode, subtype],
      )

      const categories = result.rows.sort(
        (first, second) =>
          first.display_order - second.display_order,
      )

        return response.json({
        zoneCode,
        contextSubtype: subtype,

        categories: categories.map((category) => ({
            code: category.code,
            name: category.name,
            description: category.description,
            displayOrder: category.display_order,
        })),
        })
        
    } catch (error) {
      next(error)
    }
  },
)