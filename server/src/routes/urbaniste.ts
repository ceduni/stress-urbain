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

/* -------------------------------------------------------------------------- */
/*  Score de priorité                                                          */
/* -------------------------------------------------------------------------- */
//
// Score = fréquence + intensité + persistance + vulnérabilité + proximité,
// chaque facteur noté de 1 à 5, donc un total sur 25.
// Il est calculé pour chaque problème encore ouvert (nouveau ou en cours),
// c'est-à-dire un signalement d'origine et tous ses « moi aussi ».
//
//   Fréquence     nombre de personnes différentes
//                 1 = 1, 2 = 2, 3 à 4 = 3, 5 à 9 = 4, 10 et plus = 5
//   Intensité     stress moyen du groupe (de 1 à 5, avec une décimale)
//   Persistance   temps entre le premier et le dernier signalement du groupe
//                 moins d'une semaine = 1, moins d'un mois = 2, moins de 3 mois = 3,
//                 moins de 6 mois = 4, 6 mois et plus = 5
//   Vulnérabilité type de lieu (zone principale)
//                 école ou garderie = 5, résidence pour aînés ou hôpital = 4,
//                 station de transport = 3, piste cyclable = 2, parc ou rue résidentielle = 1
//   Proximité     distance au lieu sensible le plus proche
//                 (école, garderie, hôpital, clinique, résidence pour aînés)
//                 moins de 50 m = 5, moins de 100 m = 4, moins de 200 m = 3,
//                 moins de 500 m = 2, plus loin = 1
//
// Classes : 20 et plus = critique, 15 et plus = sérieux, 10 et plus = modéré, sinon faible.

type PriorityRow = {
  id: string
  created_at: Date
  category_name: string
  zone_name: string | null
  place: string | null
  status: 'new' | 'in_progress'
  people_count: string
  report_count: string
  average_stress: string
  first_reported_at: Date
  last_reported_at: Date
  sensitive_distance_m: string | null
  frequency: number
  persistence: number
  vulnerability: number
  proximity: number
}

const priorityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
})

// GET /api/urbaniste/priorites
// Les problèmes ouverts, du score le plus élevé au plus faible
urbanisteRouter.get('/priorites', async (request, response, next) => {
  try {
    const { limit } = priorityQuerySchema.parse(request.query)

    const result = await pool.query<PriorityRow>(
      `
        WITH groups AS (
          SELECT
            report.id,
            report.created_at,
            report.status,
            report.location,
            category.name AS category_name,
            zone.name AS zone_name,
            context.zone_code,
            ${placeSelect},
            grouped.people_count,
            grouped.report_count,
            grouped.average_stress,
            grouped.first_reported_at,
            grouped.last_reported_at,
            (
              -- Distance au lieu sensible le plus proche, cherché dans un rayon d'environ 500 m
              SELECT MIN(ST_Distance(feature.geom::geography, report.location))
              FROM osm_zone_features AS feature
              WHERE ST_DWithin(feature.geom, report.location::geometry, 0.007)
                AND (
                  feature.amenity IN ('school', 'kindergarten', 'childcare', 'hospital', 'clinic', 'nursing_home')
                  OR feature.healthcare IS NOT NULL
                  OR feature.social_facility_for = 'senior'
                )
            ) AS sensitive_distance_m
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
              COUNT(DISTINCT member.user_id) AS people_count,
              COUNT(*) AS report_count,
              AVG(member.stress_level) AS average_stress,
              MIN(member.created_at) AS first_reported_at,
              MAX(member.created_at) AS last_reported_at
            FROM reports AS member
            WHERE member.id = report.id
               OR member.joined_report_id = report.id
          ) AS grouped
          WHERE report.joined_report_id IS NULL
            AND report.status IN ('new', 'in_progress')
        )
        SELECT
          groups.*,

          CASE
            WHEN people_count >= 10 THEN 5
            WHEN people_count >= 5 THEN 4
            WHEN people_count >= 3 THEN 3
            WHEN people_count = 2 THEN 2
            ELSE 1
          END AS frequency,

          CASE
            WHEN last_reported_at - first_reported_at >= INTERVAL '6 months' THEN 5
            WHEN last_reported_at - first_reported_at >= INTERVAL '3 months' THEN 4
            WHEN last_reported_at - first_reported_at >= INTERVAL '1 month' THEN 3
            WHEN last_reported_at - first_reported_at >= INTERVAL '1 week' THEN 2
            ELSE 1
          END AS persistence,

          CASE zone_code
            WHEN 'school' THEN 5
            WHEN 'daycare' THEN 5
            WHEN 'senior_residence' THEN 4
            WHEN 'health_facility' THEN 4
            WHEN 'transit_station' THEN 3
            WHEN 'bike_path' THEN 2
            ELSE 1
          END AS vulnerability,

          CASE
            WHEN sensitive_distance_m IS NULL THEN 1
            WHEN sensitive_distance_m < 50 THEN 5
            WHEN sensitive_distance_m < 100 THEN 4
            WHEN sensitive_distance_m < 200 THEN 3
            WHEN sensitive_distance_m < 500 THEN 2
            ELSE 1
          END AS proximity
        FROM groups
      `,
    )

    const priorities = result.rows
      .map((row) => {
        const intensity = Math.round(Number(row.average_stress) * 10) / 10
        const score = Math.round((row.frequency + intensity + row.persistence + row.vulnerability + row.proximity) * 10) / 10

        return {
          id: row.id,
          reference: formatReference(row.id, row.created_at),
          categoryName: row.category_name,
          zoneName: row.zone_name,
          place: row.place,
          status: row.status,
          peopleCount: Number(row.people_count),
          reportCount: Number(row.report_count),
          firstReportedAt: row.first_reported_at,
          lastReportedAt: row.last_reported_at,
          sensitiveDistanceM: row.sensitive_distance_m === null ? null : Math.round(Number(row.sensitive_distance_m)),
          factors: {
            frequency: row.frequency,
            intensity,
            persistence: row.persistence,
            vulnerability: row.vulnerability,
            proximity: row.proximity,
          },
          score,
          level: score >= 20 ? 'critical' : score >= 15 ? 'serious' : score >= 10 ? 'moderate' : 'low',
        }
      })
      // Du score le plus élevé au plus faible, puis du plus récent au plus ancien
      .sort(
        (a, b) =>
          b.score - a.score || new Date(b.lastReportedAt).getTime() - new Date(a.lastReportedAt).getTime(),
      )

    return response.json({
      total: priorities.length,
      priorities: priorities.slice(0, limit),
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return response.status(400).json({ message: 'Paramètres invalides.' })
    }
    next(error)
  }
})
