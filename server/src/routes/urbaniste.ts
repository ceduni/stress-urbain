// Routes utilisées par le site des urbanistes (dossier web/).
// Elles sont réservées aux comptes urbanistes connectés (voir requireUrbanist).
// Elles ne renvoient aucune information personnelle sur les citoyens
// (ni nom, ni courriel, ni description écrite).

import { Router } from 'express'
import { z } from 'zod'

import { pool } from '../database/pool.js'
import { requireUrbanist } from '../middleware/requireUrbanist.js'

export const urbanisteRouter = Router()

urbanisteRouter.use(requireUrbanist)

type ReportRow = {
  id: string
  created_at: Date
  category_name: string
  zone_name: string | null
  place: string | null
  stress_level: number
  status: 'new' | 'in_progress' | 'resolved' | 'rejected'
  joined_report_id: string | null
}

// Numéro affiché, par exemple SIG-2026-0042 (même format que dans l'app)
function formatReference(id: string, createdAt: Date) {
  return `SIG-${createdAt.getFullYear()}-${String(id).padStart(4, '0')}`
}

// Nom du lieu affiché pour un signalement, en prenant la première information disponible :
//   1. le nom du lieu détecté (école, parc, rue...)
//   2. l'adresse tapée par le citoyen dans la recherche
//   3. pour une station de transport sans nom (souvent une simple entrée de métro),
//      le nom de la station la plus proche, à moins de 300 m environ
//   4. sinon, l'adresse de Montréal la plus proche, à moins de 100 m
const placeSelect = `
  COALESCE(
    context.feature_name,
    report.address_label,
    CASE WHEN context.zone_code = 'transit_station' THEN (
      SELECT 'Station ' || station.name
      FROM osm_places AS station
      WHERE station.kind_value IN ('subway_station', 'station')
        AND ST_DWithin(station.geom, report.location::geometry, 0.004)
      ORDER BY station.geom::geography <-> report.location
      LIMIT 1
    ) END,
    (
      SELECT 'Près du ' || address.address_label
      FROM municipal_addresses AS address
      WHERE ST_DWithin(address.location, report.location, 100)
      ORDER BY address.location <-> report.location
      LIMIT 1
    )
  ) AS place
`

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
})

// GET /api/urbaniste/signalements?page=1&limit=20
// Tous les signalements, du plus récent au plus ancien, page par page.
urbanisteRouter.get('/signalements', async (request, response, next) => {
  try {
    const { page, limit } = listQuerySchema.parse(request.query)
    const offset = (page - 1) * limit

    const [reports, total] = await Promise.all([
      pool.query<ReportRow>(
        `
          SELECT
            report.id,
            report.created_at,
            category.name AS category_name,
            zone.name AS zone_name,
            ${placeSelect},
            report.stress_level,
            report.status,
            report.joined_report_id
          FROM reports AS report
          JOIN problem_categories AS category
            ON category.code = report.category_code
          LEFT JOIN report_zone_contexts AS context
            ON context.report_id = report.id
           AND context.is_primary = TRUE
          LEFT JOIN zone_types AS zone
            ON zone.code = context.zone_code
          ORDER BY report.created_at DESC
          LIMIT $1 OFFSET $2
        `,
        [limit, offset],
      ),
      pool.query<{ count: string }>('SELECT COUNT(*) AS count FROM reports'),
    ])

    return response.json({
      total: Number(total.rows[0]?.count ?? 0),
      page,
      limit,
      reports: reports.rows.map((report) => ({
        id: report.id,
        reference: formatReference(report.id, report.created_at),
        createdAt: report.created_at,
        categoryName: report.category_name,
        zoneName: report.zone_name,
        place: report.place,
        stressLevel: report.stress_level,
        status: report.status,
        isJoined: report.joined_report_id !== null,
      })),
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return response.status(400).json({ message: 'Paramètres de page invalides.' })
    }
    next(error)
  }
})

type MapReportRow = ReportRow & {
  latitude: number
  longitude: number
}

// GET /api/urbaniste/carte
// Tous les signalements avec leur position, pour les afficher en points sur la carte.
// On limite à 2000 points pour garder la carte rapide.
urbanisteRouter.get('/carte', async (_request, response, next) => {
  try {
    const result = await pool.query<MapReportRow>(
      `
        SELECT
          report.id,
          report.created_at,
          category.name AS category_name,
          zone.name AS zone_name,
          ${placeSelect},
          report.stress_level,
          report.status,
          report.joined_report_id,
          ST_Y(report.location::geometry) AS latitude,
          ST_X(report.location::geometry) AS longitude
        FROM reports AS report
        JOIN problem_categories AS category
          ON category.code = report.category_code
        LEFT JOIN report_zone_contexts AS context
          ON context.report_id = report.id
         AND context.is_primary = TRUE
        LEFT JOIN zone_types AS zone
          ON zone.code = context.zone_code
        ORDER BY report.created_at DESC
        LIMIT 2000
      `,
    )

    return response.json({
      reports: result.rows.map((report) => ({
        id: report.id,
        reference: formatReference(report.id, report.created_at),
        createdAt: report.created_at,
        categoryName: report.category_name,
        zoneName: report.zone_name,
        place: report.place,
        stressLevel: report.stress_level,
        status: report.status,
        isJoined: report.joined_report_id !== null,
        latitude: Number(report.latitude),
        longitude: Number(report.longitude),
      })),
    })
  } catch (error) {
    next(error)
  }
})

// GET /api/urbaniste/resume
// Les 4 chiffres clés de la Vue d'ensemble, calculés sur tous les signalements :
//   - le nombre de signalements
//   - le nombre de citoyens différents qui ont signalé
//   - le stress moyen (moyenne des niveaux de 1 à 5)
//   - la part des signalements aux niveaux 4 et 5 (très ou extrêmement stressés)
urbanisteRouter.get('/resume', async (_request, response, next) => {
  try {
    const result = await pool.query<{
      report_count: string
      citizen_count: string
      average_stress: string | null
      high_stress_count: string
    }>(
      `
        SELECT
          COUNT(*) AS report_count,
          COUNT(DISTINCT user_id) AS citizen_count,
          AVG(stress_level) AS average_stress,
          COUNT(*) FILTER (WHERE stress_level >= 4) AS high_stress_count
        FROM reports
      `,
    )

    const row = result.rows[0]
    const reportCount = Number(row?.report_count ?? 0)
    const highStressCount = Number(row?.high_stress_count ?? 0)

    return response.json({
      reportCount,
      citizenCount: Number(row?.citizen_count ?? 0),
      // Arrondi à une décimale, ou null s'il n'y a encore aucun signalement
      averageStress: row?.average_stress === null || row?.average_stress === undefined
        ? null
        : Math.round(Number(row.average_stress) * 10) / 10,
      // Pourcentage arrondi à l'unité
      highStressPercent: reportCount === 0 ? null : Math.round((highStressCount / reportCount) * 100),
    })
  } catch (error) {
    next(error)
  }
})
