// Routes utilisées par le site des urbanistes (dossier web/).
// Elles sont réservées aux comptes urbanistes connectés (voir requireUrbanist).
// Elles ne renvoient aucune information personnelle sur les citoyens
// (ni nom, ni courriel, ni description écrite).
//
// Trois façons de regrouper les signalements dans ce fichier :
//   - un signalement : une ligne de la table reports
//   - un groupe : un signalement d'origine et tous les « moi aussi » qui l'ont rejoint
//   - un lieu : les groupes du même type de problème situés à moins de 25 m les uns des autres
//
// Toutes les routes acceptent les mêmes filtres (voir readFilters plus bas).

import { Router, type Request } from 'express'
import { z } from 'zod'

import { pool } from '../database/pool.js'
import { requireUrbanist } from '../middleware/requireUrbanist.js'

export const urbanisteRouter = Router()

urbanisteRouter.use(requireUrbanist)

/* -------------------------------------------------------------------------- */
/*  Filtres                                                                    */
/* -------------------------------------------------------------------------- */

// Périodes proposées sur le site, et l'intervalle PostgreSQL correspondant
const periods = {
  '7j': '7 days',
  '30j': '30 days',
  '3m': '3 months',
  '12m': '12 months',
} as const

// Statuts proposés sur le site. « ouvert » regroupe nouveau et en cours.
const statusFilters = {
  ouvert: ['new', 'in_progress'],
  new: ['new'],
  in_progress: ['in_progress'],
  resolved: ['resolved'],
  rejected: ['rejected'],
} as const

const filtersSchema = z.object({
  periode: z.enum(['7j', '30j', '3m', '12m', 'tout']).optional().default('tout'),
  categorie: z.string().trim().max(80).optional().default(''),
  zone: z.string().trim().max(50).optional().default(''),
  statut: z.enum(['tous', 'ouvert', 'new', 'in_progress', 'resolved', 'rejected']).optional().default('tous'),
})

// Lit les filtres dans l'adresse (?periode=30j&categorie=...), et les transforme
// dans l'ordre des paramètres $1 à $4 utilisés par filteredReports
function readFilters(request: Request, forcedStatuses?: readonly string[]) {
  const filters = filtersSchema.parse(request.query)

  return [
    filters.periode === 'tout' ? null : periods[filters.periode],
    filters.categorie || null,
    filters.zone || null,
    forcedStatuses ?? (filters.statut === 'tous' ? null : statusFilters[filters.statut]),
  ]
}

// Signalements qui passent les filtres. Chaque ligne garde root_id, l'identifiant
// de son signalement d'origine (lui-même s'il n'est pas un « moi aussi »).
//   $1 période     : signalements faits pendant cette période
//   $2 catégorie   : type de problème
//   $3 zone        : type de lieu du signalement d'origine
//   $4 statuts     : statut du signalement d'origine
const filteredReports = `
  filtered AS (
    SELECT
      report.id,
      report.user_id,
      report.category_code,
      report.stress_level,
      report.created_at,
      report.joined_report_id,
      root.id AS root_id,
      root_context.zone_code AS root_zone_code
    FROM reports AS report
    JOIN reports AS root
      ON root.id = COALESCE(report.joined_report_id, report.id)
    LEFT JOIN report_zone_contexts AS root_context
      ON root_context.report_id = root.id
     AND root_context.is_primary = TRUE
    WHERE ($1::INTERVAL IS NULL OR report.created_at >= NOW() - $1::INTERVAL)
      AND ($2::TEXT IS NULL OR report.category_code = $2)
      AND ($3::TEXT IS NULL OR root_context.zone_code = $3)
      AND ($4::TEXT[] IS NULL OR root.status = ANY($4::TEXT[]))
  )
`

// Un groupe par signalement d'origine, avec ses calculs simples :
//   - report_count : nombre de signalements (origine + « moi aussi »)
//   - people_count : nombre de personnes différentes
//   - average_stress : moyenne des niveaux de stress
//   - first_reported_at et last_reported_at : premier et dernier signalement
//   - members : chaque signalement, avec son propre niveau de stress
const groupedReports = `
  groups AS (
    SELECT
      root_id AS id,
      MAX(root_zone_code) AS zone_code,
      COUNT(*) AS report_count,
      COUNT(DISTINCT user_id) AS people_count,
      AVG(stress_level) AS average_stress,
      MIN(created_at) AS first_reported_at,
      MAX(created_at) AS last_reported_at,
      json_agg(
        json_build_object(
          'id', filtered.id,
          'createdAt', filtered.created_at,
          'stressLevel', filtered.stress_level,
          'isJoined', filtered.joined_report_id IS NOT NULL
        )
        ORDER BY filtered.created_at
      ) AS members
    FROM filtered
    GROUP BY root_id
  )
`

// Vulnérabilité d'un type de lieu, de 1 à 5 (utilisée par le score de priorité) :
// école ou garderie = 5, résidence pour aînés ou hôpital = 4, station de transport = 3,
// piste cyclable = 2, parc, rue résidentielle ou zone inconnue = 1
const vulnerabilityCase = (zoneColumn: string) => `
  CASE ${zoneColumn}
    WHEN 'school' THEN 5
    WHEN 'daycare' THEN 5
    WHEN 'senior_residence' THEN 4
    WHEN 'health_facility' THEN 4
    WHEN 'transit_station' THEN 3
    WHEN 'bike_path' THEN 2
    ELSE 1
  END
`

// Lieux : les groupes du même type de problème à moins de 25 m les uns des autres.
// ST_ClusterDBSCAN fait les regroupements, en mètres grâce à la projection MTM zone 8
// (SRID 32188), et séparément pour chaque type de problème (PARTITION BY).
// Le groupe de référence (pour le nom et la zone du lieu) est celui dont la zone est la plus
// vulnérable, puis le plus ancien. Le point affiché est le centre des groupes.
const placeClusters = `
  located AS (
    SELECT
      groups.id,
      ${vulnerabilityCase('groups.zone_code')} AS vulnerability,
      report.created_at AS root_created_at,
      report.location,
      report.category_code
        || ':'
        || ST_ClusterDBSCAN(ST_Transform(report.location::geometry, 32188), eps := 25, minpoints := 1)
             OVER (PARTITION BY report.category_code) AS cluster_key
    FROM groups
    JOIN reports AS report
      ON report.id = groups.id
  ),
  clusters AS (
    SELECT
      cluster_key,
      (ARRAY_AGG(id ORDER BY vulnerability DESC, root_created_at))[1] AS id,
      ARRAY_AGG(id) AS root_ids,
      MAX(vulnerability) AS vulnerability,
      COUNT(*) AS problem_count,
      ST_Y(ST_Centroid(ST_Collect(location::geometry))) AS latitude,
      ST_X(ST_Centroid(ST_Collect(location::geometry))) AS longitude
    FROM located
    GROUP BY cluster_key
  ),
  cluster_stats AS (
    SELECT
      clusters.cluster_key,
      COUNT(*) AS report_count,
      COUNT(DISTINCT filtered.user_id) AS people_count,
      AVG(filtered.stress_level) AS average_stress,
      MIN(filtered.created_at) AS first_reported_at,
      MAX(filtered.created_at) AS last_reported_at,
      json_agg(
        json_build_object(
          'id', filtered.id,
          'createdAt', filtered.created_at,
          'stressLevel', filtered.stress_level,
          'isJoined', filtered.joined_report_id IS NOT NULL
        )
        ORDER BY filtered.created_at
      ) AS members
    FROM clusters
    JOIN filtered
      ON filtered.root_id = ANY(clusters.root_ids)
    GROUP BY clusters.cluster_key
  )
`

/* -------------------------------------------------------------------------- */
/*  Mise en forme                                                              */
/* -------------------------------------------------------------------------- */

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

// Détails d'un signalement d'origine (alias report) : catégorie, zone et lieu
const reportDetailsJoins = `
  JOIN problem_categories AS category
    ON category.code = report.category_code
  LEFT JOIN report_zone_contexts AS context
    ON context.report_id = report.id
   AND context.is_primary = TRUE
  LEFT JOIN zone_types AS zone
    ON zone.code = context.zone_code
`

type GroupRow = {
  id: string
  created_at: Date
  category_name: string
  zone_code: string | null
  zone_name: string | null
  place: string | null
  status: 'new' | 'in_progress' | 'resolved' | 'rejected'
  latitude: number
  longitude: number
  problem_count?: string
  report_count: string
  people_count: string
  average_stress: string
  first_reported_at: Date
  last_reported_at: Date
  members: { id: string; createdAt: string; stressLevel: number; isJoined: boolean }[]
}

// Arrondi à une décimale
const roundOne = (value: number) => Math.round(value * 10) / 10

// Met un groupe ou un lieu au format envoyé au site
function formatGroup(group: GroupRow) {
  return {
    id: group.id,
    reference: formatReference(group.id, group.created_at),
    createdAt: group.created_at,
    firstReportedAt: group.first_reported_at,
    lastReportedAt: group.last_reported_at,
    categoryName: group.category_name,
    zoneName: group.zone_name,
    place: group.place,
    status: group.status,
    latitude: Number(group.latitude),
    longitude: Number(group.longitude),
    // Nombre de problèmes différents regroupés au même endroit (1 pour un simple groupe)
    problemCount: Number(group.problem_count ?? 1),
    reportCount: Number(group.report_count),
    peopleCount: Number(group.people_count),
    averageStress: roundOne(Number(group.average_stress)),
    members: group.members.map((member) => ({
      id: String(member.id),
      reference: formatReference(String(member.id), new Date(member.createdAt)),
      createdAt: member.createdAt,
      stressLevel: member.stressLevel,
      isJoined: member.isJoined,
    })),
  }
}

// Requête des lieux (groupes proches réunis), avec leurs détails
const placesQuery = `
  WITH ${filteredReports}, ${groupedReports}, ${placeClusters}
  SELECT
    report.id,
    report.created_at,
    report.status,
    category.name AS category_name,
    context.zone_code,
    zone.name AS zone_name,
    ${placeSelect},
    clusters.latitude,
    clusters.longitude,
    clusters.problem_count,
    clusters.vulnerability,
    cluster_stats.report_count,
    cluster_stats.people_count,
    cluster_stats.average_stress,
    cluster_stats.first_reported_at,
    cluster_stats.last_reported_at,
    cluster_stats.members
  FROM clusters
  JOIN cluster_stats
    ON cluster_stats.cluster_key = clusters.cluster_key
  JOIN reports AS report
    ON report.id = clusters.id
  ${reportDetailsJoins}
`

// Réponse 400 si un filtre ou un paramètre est invalide, sinon on passe l'erreur plus loin
function handleError(error: unknown, response: import('express').Response, next: import('express').NextFunction) {
  if (error instanceof z.ZodError) {
    response.status(400).json({ message: 'Filtres ou paramètres invalides.' })
    return
  }
  next(error)
}

/* -------------------------------------------------------------------------- */
/*  Routes                                                                     */
/* -------------------------------------------------------------------------- */

// GET /api/urbaniste/options
// Listes des types de problème et des types de lieu, pour remplir les filtres du site
urbanisteRouter.get('/options', async (_request, response, next) => {
  try {
    const [categories, zones] = await Promise.all([
      pool.query<{ code: string; name: string }>(
        'SELECT code, name FROM problem_categories WHERE active = TRUE ORDER BY name',
      ),
      pool.query<{ code: string; name: string }>('SELECT code, name FROM zone_types ORDER BY display_order'),
    ])

    return response.json({ categories: categories.rows, zones: zones.rows })
  } catch (error) {
    next(error)
  }
})

const pageSchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
})

// GET /api/urbaniste/signalements?page=1&limit=20 (+ filtres)
// Les groupes de signalements (origine + « moi aussi »), page par page,
// du plus récemment signalé au plus ancien.
urbanisteRouter.get('/signalements', async (request, response, next) => {
  try {
    const filters = readFilters(request)
    const { page, limit } = pageSchema.parse(request.query)
    const offset = (page - 1) * limit

    const [groups, totals] = await Promise.all([
      pool.query<GroupRow>(
        `
          WITH ${filteredReports}, ${groupedReports}
          SELECT
            report.id,
            report.created_at,
            report.status,
            category.name AS category_name,
            context.zone_code,
            zone.name AS zone_name,
            ${placeSelect},
            ST_Y(report.location::geometry) AS latitude,
            ST_X(report.location::geometry) AS longitude,
            groups.report_count,
            groups.people_count,
            groups.average_stress,
            groups.first_reported_at,
            groups.last_reported_at,
            groups.members
          FROM groups
          JOIN reports AS report
            ON report.id = groups.id
          ${reportDetailsJoins}
          ORDER BY groups.last_reported_at DESC
          LIMIT $5 OFFSET $6
        `,
        [...filters, limit, offset],
      ),
      pool.query<{ group_count: string; report_count: string }>(
        `
          WITH ${filteredReports}
          SELECT
            COUNT(DISTINCT root_id) AS group_count,
            COUNT(*) AS report_count
          FROM filtered
        `,
        filters,
      ),
    ])

    return response.json({
      total: Number(totals.rows[0]?.group_count ?? 0),
      reportTotal: Number(totals.rows[0]?.report_count ?? 0),
      page,
      limit,
      groups: groups.rows.map(formatGroup),
    })
  } catch (error) {
    handleError(error, response, next)
  }
})

// GET /api/urbaniste/carte (+ filtres)
// Les lieux pour la carte : les groupes proches du même problème sont réunis en un seul point.
// On limite à 2000 points pour garder la carte rapide.
urbanisteRouter.get('/carte', async (request, response, next) => {
  try {
    const filters = readFilters(request)

    const result = await pool.query<GroupRow>(
      `
        ${placesQuery}
        ORDER BY cluster_stats.last_reported_at DESC
        LIMIT 2000
      `,
      filters,
    )

    return response.json({ groups: result.rows.map(formatGroup) })
  } catch (error) {
    handleError(error, response, next)
  }
})

// GET /api/urbaniste/resume (+ filtres)
// Les 4 chiffres clés de la Vue d'ensemble :
//   - le nombre de signalements
//   - le nombre de citoyens différents qui ont signalé
//   - le stress moyen (moyenne des niveaux de 1 à 5)
//   - la part des signalements aux niveaux 4 et 5 (très ou extrêmement stressés)
urbanisteRouter.get('/resume', async (request, response, next) => {
  try {
    const filters = readFilters(request)

    const result = await pool.query<{
      report_count: string
      citizen_count: string
      average_stress: string | null
      high_stress_count: string
    }>(
      `
        WITH ${filteredReports}
        SELECT
          COUNT(*) AS report_count,
          COUNT(DISTINCT user_id) AS citizen_count,
          AVG(stress_level) AS average_stress,
          COUNT(*) FILTER (WHERE stress_level >= 4) AS high_stress_count
        FROM filtered
      `,
      filters,
    )

    const row = result.rows[0]
    const reportCount = Number(row?.report_count ?? 0)
    const highStressCount = Number(row?.high_stress_count ?? 0)

    return response.json({
      reportCount,
      citizenCount: Number(row?.citizen_count ?? 0),
      // null s'il n'y a encore aucun signalement
      averageStress:
        row?.average_stress === null || row?.average_stress === undefined
          ? null
          : roundOne(Number(row.average_stress)),
      // Pourcentage arrondi à l'unité
      highStressPercent: reportCount === 0 ? null : Math.round((highStressCount / reportCount) * 100),
    })
  } catch (error) {
    handleError(error, response, next)
  }
})

// GET /api/urbaniste/graphes (+ filtres)
// Les données des graphes de la Vue d'ensemble, toutes calculées en SQL :
//   - weekly : nombre de signalements par semaine, sur les 12 dernières semaines
//   - stressLevels : nombre de signalements pour chaque niveau de stress, de 1 à 5
//   - byCategory : nombre de signalements et stress moyen par type de problème
//   - byZone : nombre de signalements et stress moyen par type de lieu
urbanisteRouter.get('/graphes', async (request, response, next) => {
  try {
    const filters = readFilters(request)

    const [weekly, stressLevels, byCategory, byZone] = await Promise.all([
      // Les 12 semaines sont générées même s'il n'y a aucun signalement,
      // pour que le graphe montre aussi les semaines à zéro
      pool.query<{ week_start: Date; report_count: string }>(
        `
          WITH ${filteredReports}
          SELECT
            week.week_start,
            COUNT(filtered.id) AS report_count
          FROM generate_series(
            date_trunc('week', NOW()) - INTERVAL '11 weeks',
            date_trunc('week', NOW()),
            INTERVAL '1 week'
          ) AS week(week_start)
          LEFT JOIN filtered
            ON filtered.created_at >= week.week_start
           AND filtered.created_at < week.week_start + INTERVAL '1 week'
          GROUP BY week.week_start
          ORDER BY week.week_start
        `,
        filters,
      ),

      pool.query<{ level: number; report_count: string }>(
        `
          WITH ${filteredReports}
          SELECT
            level,
            COUNT(filtered.id) AS report_count
          FROM generate_series(1, 5) AS level
          LEFT JOIN filtered
            ON filtered.stress_level = level
          GROUP BY level
          ORDER BY level
        `,
        filters,
      ),

      pool.query<{ name: string; report_count: string; average_stress: string }>(
        `
          WITH ${filteredReports}
          SELECT
            category.name,
            COUNT(*) AS report_count,
            AVG(filtered.stress_level) AS average_stress
          FROM filtered
          JOIN problem_categories AS category
            ON category.code = filtered.category_code
          GROUP BY category.name
          ORDER BY average_stress DESC, report_count DESC
        `,
        filters,
      ),

      pool.query<{ name: string; report_count: string; average_stress: string }>(
        `
          WITH ${filteredReports}
          SELECT
            zone.name,
            COUNT(*) AS report_count,
            AVG(filtered.stress_level) AS average_stress
          FROM filtered
          JOIN zone_types AS zone
            ON zone.code = filtered.root_zone_code
          GROUP BY zone.name
          ORDER BY average_stress DESC, report_count DESC
        `,
        filters,
      ),
    ])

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
        averageStress: roundOne(Number(row.average_stress)),
      })),
      byZone: byZone.rows.map((row) => ({
        name: row.name,
        reportCount: Number(row.report_count),
        averageStress: roundOne(Number(row.average_stress)),
      })),
    })
  } catch (error) {
    handleError(error, response, next)
  }
})

/* -------------------------------------------------------------------------- */
/*  Score de priorité                                                          */
/* -------------------------------------------------------------------------- */
//
// Score = fréquence + intensité + persistance + vulnérabilité + proximité,
// chaque facteur noté de 1 à 5, donc un total sur 25.
// Il est calculé pour chaque lieu où un problème est encore ouvert (nouveau ou en cours) :
// les signalements du même type de problème à moins de 25 m, « moi aussi » compris.
//
//   Fréquence     nombre de personnes différentes
//                 1 = 1, 2 = 2, 3 à 4 = 3, 5 à 9 = 4, 10 et plus = 5
//   Intensité     stress moyen (de 1 à 5, avec une décimale)
//   Persistance   temps entre le premier et le dernier signalement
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

function frequencyScore(peopleCount: number) {
  if (peopleCount >= 10) return 5
  if (peopleCount >= 5) return 4
  if (peopleCount >= 3) return 3
  if (peopleCount === 2) return 2
  return 1
}

function persistenceScore(firstReportedAt: Date, lastReportedAt: Date) {
  const days = (lastReportedAt.getTime() - firstReportedAt.getTime()) / (24 * 60 * 60 * 1000)
  if (days >= 182) return 5
  if (days >= 91) return 4
  if (days >= 30) return 3
  if (days >= 7) return 2
  return 1
}

function proximityScore(distance: number | null) {
  if (distance === null) return 1
  if (distance < 50) return 5
  if (distance < 100) return 4
  if (distance < 200) return 3
  if (distance < 500) return 2
  return 1
}

const priorityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
})

// GET /api/urbaniste/priorites (+ filtres, sauf le statut : seuls les problèmes ouverts comptent)
// Les lieux avec un problème ouvert, du score le plus élevé au plus faible
urbanisteRouter.get('/priorites', async (request, response, next) => {
  try {
    const filters = readFilters(request, statusFilters.ouvert)
    const { limit } = priorityQuerySchema.parse(request.query)

    const result = await pool.query<GroupRow & { vulnerability: number; sensitive_distance_m: string | null }>(
      `
        SELECT
          places.*,
          (
            -- Distance au lieu sensible le plus proche, cherché dans un rayon d'environ 500 m
            SELECT MIN(ST_Distance(feature.geom::geography, point.location))
            FROM osm_zone_features AS feature
            WHERE ST_DWithin(feature.geom, point.location::geometry, 0.007)
              AND (
                feature.amenity IN ('school', 'kindergarten', 'childcare', 'hospital', 'clinic', 'nursing_home')
                OR feature.healthcare IS NOT NULL
                OR feature.social_facility_for = 'senior'
              )
          ) AS sensitive_distance_m
        FROM (${placesQuery}) AS places
        CROSS JOIN LATERAL (
          SELECT ST_SetSRID(ST_MakePoint(places.longitude, places.latitude), 4326)::geography AS location
        ) AS point
      `,
      filters,
    )

    const priorities = result.rows
      .map((row) => {
        const place = formatGroup(row)
        const distance = row.sensitive_distance_m === null ? null : Math.round(Number(row.sensitive_distance_m))
        const factors = {
          frequency: frequencyScore(place.peopleCount),
          intensity: place.averageStress,
          persistence: persistenceScore(new Date(row.first_reported_at), new Date(row.last_reported_at)),
          // Calculée en SQL (vulnerabilityCase) : la zone la plus vulnérable du lieu
          vulnerability: Number(row.vulnerability),
          proximity: proximityScore(distance),
        }
        const score = roundOne(
          factors.frequency + factors.intensity + factors.persistence + factors.vulnerability + factors.proximity,
        )

        return {
          ...place,
          sensitiveDistanceM: distance,
          factors,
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
    handleError(error, response, next)
  }
})
