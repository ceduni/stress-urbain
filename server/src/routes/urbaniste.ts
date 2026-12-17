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

// Un groupe = un signalement d'origine et tous les « moi aussi » qui l'ont rejoint.
// Les « moi aussi » pointent toujours vers le signalement d'origine (joined_report_id).
type GroupRow = {
  id: string
  created_at: Date
  category_name: string
  zone_name: string | null
  place: string | null
  status: 'new' | 'in_progress' | 'resolved' | 'rejected'
  latitude: number
  longitude: number
  report_count: string
  people_count: string
  average_stress: string
  last_reported_at: Date
  members: { id: string; createdAt: string; stressLevel: number; isJoined: boolean }[]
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

// Requête commune : un groupe par signalement d'origine, avec ses calculs simples
//   - report_count : nombre de signalements dans le groupe (origine + « moi aussi »)
//   - people_count : nombre de personnes différentes
//   - average_stress : moyenne des niveaux de stress de tout le groupe
//   - last_reported_at : date du signalement le plus récent du groupe
//   - members : chaque signalement du groupe, avec son propre niveau de stress
const groupSelect = `
  SELECT
    report.id,
    report.created_at,
    category.name AS category_name,
    zone.name AS zone_name,
    ${placeSelect},
    report.status,
    ST_Y(report.location::geometry) AS latitude,
    ST_X(report.location::geometry) AS longitude,
    grouped.report_count,
    grouped.people_count,
    grouped.average_stress,
    grouped.last_reported_at,
    grouped.members
  FROM reports AS report
  JOIN problem_categories AS category
    ON category.code = report.category_code
  LEFT JOIN report_zone_contexts AS context
    ON context.report_id = report.id
   AND context.is_primary = TRUE
  LEFT JOIN zone_types AS zone
    ON zone.code = context.zone_code
  CROSS JOIN LATERAL (
    SELECT
      COUNT(*) AS report_count,
      COUNT(DISTINCT member.user_id) AS people_count,
      AVG(member.stress_level) AS average_stress,
      MAX(member.created_at) AS last_reported_at,
      json_agg(
        json_build_object(
          'id', member.id,
          'createdAt', member.created_at,
          'stressLevel', member.stress_level,
          'isJoined', member.joined_report_id IS NOT NULL
        )
        ORDER BY member.created_at
      ) AS members
    FROM reports AS member
    WHERE member.id = report.id
       OR member.joined_report_id = report.id
  ) AS grouped
  WHERE report.joined_report_id IS NULL
`

// Met un groupe au format envoyé au site
function formatGroup(group: GroupRow) {
  return {
    id: group.id,
    reference: formatReference(group.id, group.created_at),
    createdAt: group.created_at,
    lastReportedAt: group.last_reported_at,
    categoryName: group.category_name,
    zoneName: group.zone_name,
    place: group.place,
    status: group.status,
    latitude: Number(group.latitude),
    longitude: Number(group.longitude),
    reportCount: Number(group.report_count),
    peopleCount: Number(group.people_count),
    // Arrondi à une décimale
    averageStress: Math.round(Number(group.average_stress) * 10) / 10,
    members: group.members.map((member) => ({
      id: String(member.id),
      reference: formatReference(String(member.id), new Date(member.createdAt)),
      createdAt: member.createdAt,
      stressLevel: member.stressLevel,
      isJoined: member.isJoined,
    })),
  }
}

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
})

// GET /api/urbaniste/signalements?page=1&limit=20
// Les groupes de signalements (origine + « moi aussi »), page par page,
// du plus récemment signalé au plus ancien.
urbanisteRouter.get('/signalements', async (request, response, next) => {
  try {
    const { page, limit } = listQuerySchema.parse(request.query)
    const offset = (page - 1) * limit

    const [groups, total] = await Promise.all([
      pool.query<GroupRow>(
        `
          ${groupSelect}
          ORDER BY grouped.last_reported_at DESC
          LIMIT $1 OFFSET $2
        `,
        [limit, offset],
      ),
      pool.query<{ group_count: string; report_count: string }>(
        `
          SELECT
            COUNT(*) FILTER (WHERE joined_report_id IS NULL) AS group_count,
            COUNT(*) AS report_count
          FROM reports
        `,
      ),
    ])

    return response.json({
      total: Number(total.rows[0]?.group_count ?? 0),
      reportTotal: Number(total.rows[0]?.report_count ?? 0),
      page,
      limit,
      groups: groups.rows.map(formatGroup),
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return response.status(400).json({ message: 'Paramètres de page invalides.' })
    }
    next(error)
  }
})

// GET /api/urbaniste/carte
// Tous les groupes avec leur position (celle du signalement d'origine), pour la carte.
// On limite à 2000 groupes pour garder la carte rapide.
urbanisteRouter.get('/carte', async (_request, response, next) => {
  try {
    const result = await pool.query<GroupRow>(
      `
        ${groupSelect}
        ORDER BY grouped.last_reported_at DESC
        LIMIT 2000
      `,
    )

    return response.json({ groups: result.rows.map(formatGroup) })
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

// GET /api/urbaniste/graphes
// Les données des graphes de la Vue d'ensemble, toutes calculées en SQL :
//   - weekly : nombre de signalements par semaine, sur les 12 dernières semaines
//   - stressLevels : nombre de signalements pour chaque niveau de stress, de 1 à 5
//   - byCategory : nombre de signalements et stress moyen par type de problème
//   - byZone : nombre de signalements et stress moyen par type de lieu (zone principale)
urbanisteRouter.get('/graphes', async (_request, response, next) => {
  try {
    const [weekly, stressLevels, byCategory, byZone] = await Promise.all([
      // Les 12 semaines sont générées même s'il n'y a aucun signalement,
      // pour que le graphe montre aussi les semaines à zéro
      pool.query<{ week_start: Date; report_count: string }>(
        `
          SELECT
            week.week_start,
            COUNT(report.id) AS report_count
          FROM generate_series(
            date_trunc('week', NOW()) - INTERVAL '11 weeks',
            date_trunc('week', NOW()),
            INTERVAL '1 week'
          ) AS week(week_start)
          LEFT JOIN reports AS report
            ON report.created_at >= week.week_start
           AND report.created_at < week.week_start + INTERVAL '1 week'
          GROUP BY week.week_start
          ORDER BY week.week_start
        `,
      ),

      pool.query<{ level: number; report_count: string }>(
        `
          SELECT
            level,
            COUNT(report.id) AS report_count
          FROM generate_series(1, 5) AS level
          LEFT JOIN reports AS report
            ON report.stress_level = level
          GROUP BY level
          ORDER BY level
        `,
      ),

      pool.query<{ name: string; report_count: string; average_stress: string }>(
        `
          SELECT
            category.name,
            COUNT(*) AS report_count,
            AVG(report.stress_level) AS average_stress
          FROM reports AS report
          JOIN problem_categories AS category
            ON category.code = report.category_code
          GROUP BY category.name
          ORDER BY average_stress DESC, report_count DESC
        `,
      ),

      pool.query<{ name: string; report_count: string; average_stress: string }>(
        `
          SELECT
            zone.name,
            COUNT(*) AS report_count,
            AVG(report.stress_level) AS average_stress
          FROM reports AS report
          JOIN report_zone_contexts AS context
            ON context.report_id = report.id
           AND context.is_primary = TRUE
          JOIN zone_types AS zone
            ON zone.code = context.zone_code
          GROUP BY zone.name
          ORDER BY average_stress DESC, report_count DESC
        `,
      ),
    ])

    // Moyenne arrondie à une décimale
    const round = (value: string) => Math.round(Number(value) * 10) / 10

    return response.json({
      weekly: weekly.rows.map((row) => ({
        weekStart: row.week_start,
        reportCount: Number(row.report_count),
      })),
      stressLevels: stressLevels.rows.map((row) => ({
        level: Number(row.level),
        reportCount: Number(row.report_count),
      })),
      byCategory: byCategory.rows.map((row) => ({
        name: row.name,
        reportCount: Number(row.report_count),
        averageStress: round(row.average_stress),
      })),
      byZone: byZone.rows.map((row) => ({
        name: row.name,
        reportCount: Number(row.report_count),
        averageStress: round(row.average_stress),
      })),
    })
  } catch (error) {
    next(error)
  }
})
