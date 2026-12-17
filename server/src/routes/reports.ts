/**
 * Routes des signalements, sous /api/reports. C'est le coeur de l'app.
 *
 * GET  /api/reports/questions       questions du formulaire selon la zone et la catégorie
 * POST /api/reports                 enregistrer un signalement et ses réponses
 * POST /api/reports/:id/photos      ajouter une photo à un signalement
 * GET  /api/reports/mine            signalements de l'utilisateur connecté et compteurs
 * GET  /api/reports/map             signalements visibles sur la carte (anonymes)
 * GET  /api/reports/nearby          groupes du même problème tout près d'un point
 * GET  /api/reports/:id             détail d'un signalement de l'utilisateur connecté
 */

import { randomUUID } from 'node:crypto'
import { mkdirSync, unlink } from 'node:fs'
import path from 'node:path'

import { Router, type NextFunction, type Request, type Response } from 'express'
import multer from 'multer'
import type { PoolClient } from 'pg'
import { z } from 'zod'

import { pool } from '../database/pool.js'
import { requireAuthentication } from '../middleware/requireAuthentication.js'

export const reportsRouter = Router()

// Toutes les routes de ce fichier demandent d'être connecté
reportsRouter.use(requireAuthentication)

/* -------------------------------------------------------------------------- */
/*  Photos                                                                     */
/* -------------------------------------------------------------------------- */

// Les photos sont enregistrées dans server/uploads.
// Ce dossier n'est pas envoyé sur GitHub.
export const uploadsDirectory = path.resolve('uploads')
mkdirSync(uploadsDirectory, { recursive: true })

// Au plus 3 photos par signalement
const maximumPhotosPerReport = 3

// Formats d'image acceptés, avec l'extension donnée au fichier enregistré
const photoExtensions: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
}

// multer reçoit le fichier envoyé par l'app et l'écrit dans le dossier uploads
const photoUpload = multer({
  storage: multer.diskStorage({
    destination: uploadsDirectory,

    // Nom aléatoire, donc impossible de deviner l'adresse d'une photo
    filename: (_request, file, callback) => {
      callback(null, `${randomUUID()}${photoExtensions[file.mimetype] ?? ''}`)
    },
  }),

  // 8 Mo maximum et un seul fichier par envoi
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 1,
  },

  fileFilter: (_request, file, callback) => {
    callback(null, file.mimetype in photoExtensions)
  },
})

// Adresse publique d'une photo, servie par index.ts
function photoUrl(fileName: string) {
  return `/uploads/${fileName}`
}

/* -------------------------------------------------------------------------- */
/*  Questions du formulaire                                                    */
/* -------------------------------------------------------------------------- */

// Les 8 types de zones connus par l'app
const zoneCodes = [
  'school',
  'daycare',
  'transit_station',
  'bike_path',
  'residential_street',
  'health_facility',
  'park',
  'senior_residence',
] as const

const contextSubtypes = ['all', 'bus', 'metro_rail'] as const

type QuestionOption = {
  value: string
  label: string
}

type QuestionRow = {
  code: string
  section: 'common' | 'zone' | 'category'
  label: string
  help_text: string | null
  answer_type: 'single' | 'multiple' | 'boolean'
  options: QuestionOption[]
  is_required: boolean
  display_order: number
}

// Transforme une question de la base en objet JSON pour l'app
function formatQuestion(question: QuestionRow) {
  return {
    code: question.code,
    section: question.section,
    label: question.label,
    helpText: question.help_text,
    answerType: question.answer_type,
    options: question.options,
    required: question.is_required,
  }
}

// Questions qui s'appliquent à une zone et à une catégorie.
// Une question sans règle de ciblage est posée à tout le monde. Sinon, elle est
// posée si une de ses règles correspond à la zone et à la catégorie choisies.
// Elles sont triées par section, d'abord le problème, puis le lieu, puis le ressenti.
async function loadQuestions(
  zoneCode: string,
  categoryCode: string,
  database: Pick<PoolClient, 'query'> = pool,
) {
  const result = await database.query<QuestionRow>(
    `
      SELECT
        question.code,
        question.section,
        question.label,
        question.help_text,
        question.answer_type,
        question.options,
        question.is_required,
        question.display_order

      FROM report_questions AS question

      WHERE question.active = TRUE
        AND (
          -- Sans cible : la question est posée pour tous les signalements
          NOT EXISTS (
            SELECT 1
            FROM report_question_targets AS target
            WHERE target.question_code = question.code
          )

          -- Avec des cibles : au moins une doit correspondre
          -- à la zone ET à la catégorie (une valeur vide veut dire toutes)
          OR EXISTS (
            SELECT 1
            FROM report_question_targets AS target
            WHERE target.question_code = question.code
              AND (target.zone_code IS NULL OR target.zone_code = $1)
              AND (target.category_code IS NULL OR target.category_code = $2)
          )
        )

      ORDER BY
        CASE question.section
          WHEN 'category' THEN 1
          WHEN 'zone' THEN 2
          ELSE 3
        END,
        question.display_order
    `,
    [zoneCode, categoryCode],
  )

  return result.rows
}

// Vérifie qu'une catégorie est bien proposée pour cette zone
async function categoryBelongsToZone(
  zoneCode: string,
  categoryCode: string,
  contextSubtype: string,
) {
  const result = await pool.query(
    `
      SELECT 1
      FROM zone_problem_categories AS association
      JOIN problem_categories AS category
        ON category.code = association.category_code
      WHERE association.zone_code = $1
        AND association.category_code = $2
        AND category.active = TRUE
        AND (
          association.context_subtype = 'all'
          OR association.context_subtype = $3
          OR $3 = 'all'
        )
      LIMIT 1
    `,
    [zoneCode, categoryCode, contextSubtype],
  )

  return (result.rowCount ?? 0) > 0
}

const questionsQuerySchema = z.object({
  zone: z.enum(zoneCodes),
  category: z.string().min(1).max(80),
})

// GET /api/reports/questions?zone=...&category=...
// Renvoie les questions du formulaire adaptées à ce que le citoyen signale.
reportsRouter.get('/questions', async (request, response, next) => {
  try {
    const validation = questionsQuerySchema.safeParse(request.query)

    if (!validation.success) {
      return response.status(400).json({
        message: 'La zone ou la catégorie est invalide.',
      })
    }

    const { zone, category } = validation.data
    const questions = await loadQuestions(zone, category)

    return response.json({
      zoneCode: zone,
      categoryCode: category,
      questions: questions.map(formatQuestion),
    })
  } catch (error) {
    next(error)
  }
})

/* -------------------------------------------------------------------------- */
/*  Validation des réponses                                                    */
/* -------------------------------------------------------------------------- */

type AnswerValue = string | string[] | boolean

// Vérifie chaque réponse selon le type de la question et ses choix possibles.
// Renvoie les réponses nettoyées, ou la liste des erreurs.
function validateAnswers(
  questions: QuestionRow[],
  answers: Record<string, AnswerValue>,
) {
  const errors: Record<string, string[]> = {}
  const cleanedAnswers: Array<{ code: string; value: AnswerValue }> = []
  const questionsByCode = new Map(questions.map((question) => [question.code, question]))

  for (const code of Object.keys(answers)) {
    if (!questionsByCode.has(code)) {
      errors[code] = ['Cette question ne s’applique pas à ce signalement.']
    }
  }

  for (const question of questions) {
    const value = answers[question.code]
    const allowedValues = new Set(question.options.map((option) => option.value))

    const isEmpty =
      value === undefined ||
      value === '' ||
      (Array.isArray(value) && value.length === 0)

    if (isEmpty) {
      if (question.is_required && question.answer_type !== 'boolean') {
        errors[question.code] = ['Cette question est obligatoire.']
      }

      // Une case oui ou non non cochée veut dire non
      if (question.answer_type === 'boolean') {
        cleanedAnswers.push({ code: question.code, value: false })
      }

      continue
    }

    if (question.answer_type === 'boolean') {
      if (typeof value !== 'boolean') {
        errors[question.code] = ['La réponse doit être oui ou non.']
      } else {
        cleanedAnswers.push({ code: question.code, value })
      }
      continue
    }

    if (question.answer_type === 'single') {
      if (typeof value !== 'string' || !allowedValues.has(value)) {
        errors[question.code] = ['Ce choix n’est pas valide.']
      } else {
        cleanedAnswers.push({ code: question.code, value })
      }
      continue
    }

    // Choix multiples
    if (
      !Array.isArray(value) ||
      !value.every((item) => typeof item === 'string' && allowedValues.has(item))
    ) {
      errors[question.code] = ['Un des choix n’est pas valide.']
    } else {
      cleanedAnswers.push({ code: question.code, value: [...new Set(value)] })
    }
  }

  return { errors, cleanedAnswers }
}

/* -------------------------------------------------------------------------- */
/*  Création d'un signalement                                                  */
/* -------------------------------------------------------------------------- */

// Forme attendue d'un signalement envoyé par l'app.
// answers contient les réponses, avec le code de la question comme clé.
const createReportSchema = z.object({
  categoryCode: z.string().min(1).max(80),
  stressLevel: z.number().int().min(1).max(5),
  description: z.string().trim().max(2000).nullable().optional(),

  location: z.object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000).nullable(),
    source: z.enum(['geolocation', 'manual', 'address']),
    addressLabel: z.string().trim().max(300).nullable(),
  }),

  selectedContext: z.object({
    zoneCode: z.enum(zoneCodes),
    contextSubtype: z.enum(contextSubtypes),
    selectionMethod: z.enum(['osm', 'manual']),
    osmElementType: z.string().max(20).nullable(),
    osmId: z.string().regex(/^\d+$/).nullable(),
  }),

  answers: z.record(
    z.string(),
    z.union([z.string().max(80), z.array(z.string().max(80)).max(20), z.boolean()]),
  ),

  // Rempli seulement pour un "moi aussi" : le signalement que la personne rejoint
  joinedReportId: z.string().regex(/^\d+$/).nullable().optional(),
})

type DetectedContextRow = {
  zone_code: string
  context_subtype: string
  osm_element_type: string
  osm_id: string
  osm_key: string
  osm_value: string
  feature_name: string | null
  distance_m: string
  osm_tags: Record<string, string>
}

// Vérifie qu'on peut rejoindre ce signalement avec un "moi aussi".
// Il doit exister, être encore ouvert, avoir la même catégorie, et la personne
// ne doit pas déjà faire partie du groupe. Renvoie l'id du premier signalement du groupe.
type JoinCheck = { ok: true; rootId: string } | { ok: false; status: number; error: string }

async function checkJoinTarget(
  reportId: string,
  categoryCode: string,
  userId: string,
): Promise<JoinCheck> {
  const target = await pool.query<{
    root_id: string
    category_code: string
    status: string
  }>(
    `
      SELECT
        COALESCE(report.joined_report_id, report.id) AS root_id,
        root.category_code,
        root.status
      FROM reports AS report
      JOIN reports AS root
        ON root.id = COALESCE(report.joined_report_id, report.id)
      WHERE report.id = $1
    `,
    [reportId],
  )

  const row = target.rows[0]

  if (!row) {
    return { ok: false, status: 404, error: 'Le signalement à rejoindre est introuvable.' }
  }

  if (row.category_code !== categoryCode) {
    return { ok: false, status: 400, error: 'Ce signalement concerne un autre problème.' }
  }

  if (!['new', 'in_progress'].includes(row.status)) {
    return { ok: false, status: 400, error: 'Ce problème est déjà réglé ou fermé.' }
  }

  const alreadyMember = await pool.query(
    `
      SELECT 1
      FROM reports
      WHERE (id = $1 OR joined_report_id = $1)
        AND user_id = $2
      LIMIT 1
    `,
    [row.root_id, userId],
  )

  if ((alreadyMember.rowCount ?? 0) > 0) {
    return { ok: false, status: 409, error: 'Vous avez déjà signalé ce problème.' }
  }

  return { ok: true, rootId: row.root_id }
}

// Numéro affiché au citoyen, par exemple SIG-2026-0042.
// Il est calculé avec l'année et l'id, il n'est pas stocké dans la base.
function formatReference(id: string | number, createdAt: Date) {
  return `SIG-${createdAt.getFullYear()}-${String(id).padStart(4, '0')}`
}

// POST /api/reports
// Enregistre un signalement. Le serveur vérifie tout avant d'écrire.
// 1. La catégorie doit exister pour la zone choisie.
// 2. Chaque réponse doit correspondre au type et aux choix de sa question.
// 3. La détection des zones est refaite ici, à partir du point GPS.
// 4. Signalement, zones et réponses sont écrits en une seule transaction.
reportsRouter.post('/', async (request, response, next) => {
  const validation = createReportSchema.safeParse(request.body)

  if (!validation.success) {
    return response.status(400).json({
      message: 'Certaines informations du signalement sont invalides.',
      errors: validation.error.flatten().fieldErrors,
    })
  }

  const report = validation.data
  const { selectedContext, location } = report

  let client: PoolClient | null = null

  try {
    const isValidCategory = await categoryBelongsToZone(
      selectedContext.zoneCode,
      report.categoryCode,
      selectedContext.contextSubtype,
    )

    if (!isValidCategory) {
      return response.status(400).json({
        message: 'Cette catégorie n’est pas proposée pour cette zone.',
      })
    }

    // "Moi aussi" : on vérifie le signalement rejoint et on garde le premier du groupe
    let joinedReportId: string | null = null

    if (report.joinedReportId) {
      const join = await checkJoinTarget(
        report.joinedReportId,
        report.categoryCode,
        request.session.userId!,
      )

      if (!join.ok) {
        return response.status(join.status).json({ message: join.error })
      }

      joinedReportId = join.rootId
    }

    // Pour un "moi aussi", le problème est déjà décrit par les autres.
    // On ne garde donc que les questions sur le ressenti.
    const allQuestions = await loadQuestions(selectedContext.zoneCode, report.categoryCode)
    const questions = joinedReportId
      ? allQuestions.filter((question) => question.section === 'common')
      : allQuestions
    const { errors, cleanedAnswers } = validateAnswers(questions, report.answers)

    if (Object.keys(errors).length > 0) {
      return response.status(400).json({
        message: 'Certaines réponses sont manquantes ou invalides.',
        errors,
      })
    }

    // La détection des zones est refaite par le serveur.
    // On ne se fie pas aux zones envoyées par le téléphone.
    const detection = await pool.query<DetectedContextRow>(
      `
        SELECT
          zone_code,
          context_subtype,
          osm_element_type,
          osm_id,
          osm_key,
          osm_value,
          feature_name,
          distance_m,
          osm_tags
        FROM detect_zone_contexts($1, $2, 20)
      `,
      [location.latitude, location.longitude],
    )

    const selectedDetectedContext =
      selectedContext.selectionMethod === 'osm'
        ? detection.rows.find(
            (context) =>
              context.zone_code === selectedContext.zoneCode &&
              context.osm_element_type === selectedContext.osmElementType &&
              String(context.osm_id) === selectedContext.osmId,
          ) ?? null
        : null

    // Début de la transaction. Si une étape échoue, rien n'est enregistré.
    client = await pool.connect()
    await client.query('BEGIN')

    const insertedReport = await client.query<{ id: string; created_at: Date }>(
      `
        INSERT INTO reports (
          user_id,
          category_code,
          stress_level,
          description,
          occurred_at,
          location,
          location_accuracy_m,
          location_source,
          address_label,
          joined_report_id
        )
        VALUES (
          $1, $2, $3, $4, NOW(),
          ST_SetSRID(ST_MakePoint($5, $6), 4326)::GEOGRAPHY,
          $7, $8, $9, $10
        )
        RETURNING id, created_at
      `,
      [
        request.session.userId,
        report.categoryCode,
        report.stressLevel,
        report.description || null,
        location.longitude,
        location.latitude,
        location.accuracy,
        location.source,
        location.addressLabel,
        joinedReportId,
      ],
    )

    const createdReport = insertedReport.rows[0]

    if (!createdReport) {
      throw new Error('Le signalement n’a pas été créé.')
    }

    // Zone principale, celle choisie par le citoyen
    await client.query(
      `
        INSERT INTO report_zone_contexts (
          report_id, zone_code, context_subtype, is_primary,
          osm_element_type, osm_id, osm_key, osm_value,
          feature_name, distance_m, osm_tags
        )
        VALUES ($1, $2, $3, TRUE, $4, $5, $6, $7, $8, $9, $10)
      `,
      [
        createdReport.id,
        selectedContext.zoneCode,
        selectedContext.contextSubtype,
        selectedDetectedContext?.osm_element_type ?? null,
        selectedDetectedContext?.osm_id ?? null,
        selectedDetectedContext?.osm_key ?? null,
        selectedDetectedContext?.osm_value ?? null,
        selectedDetectedContext?.feature_name ?? null,
        selectedDetectedContext?.distance_m ?? null,
        selectedDetectedContext?.osm_tags ?? {},
      ],
    )

    // Autres zones détectées autour du point, gardées pour les analyses
    for (const context of detection.rows) {
      if (context === selectedDetectedContext) {
        continue
      }

      await client.query(
        `
          INSERT INTO report_zone_contexts (
            report_id, zone_code, context_subtype, is_primary,
            osm_element_type, osm_id, osm_key, osm_value,
            feature_name, distance_m, osm_tags
          )
          VALUES ($1, $2, $3, FALSE, $4, $5, $6, $7, $8, $9, $10)
        `,
        [
          createdReport.id,
          context.zone_code,
          context.context_subtype,
          context.osm_element_type,
          context.osm_id,
          context.osm_key,
          context.osm_value,
          context.feature_name,
          context.distance_m,
          context.osm_tags,
        ],
      )
    }

    // Une ligne par réponse, ce qui permet de les compter facilement en SQL
    for (const answer of cleanedAnswers) {
      await client.query(
        `
          INSERT INTO report_answers (report_id, question_code, answer)
          VALUES ($1, $2, $3::JSONB)
        `,
        [createdReport.id, answer.code, JSON.stringify(answer.value)],
      )
    }

    // Tout s'est bien passé, on valide la transaction
    await client.query('COMMIT')

    return response.status(201).json({
      message: 'Le signalement a été enregistré.',
      report: {
        id: createdReport.id,
        reference: formatReference(createdReport.id, createdReport.created_at),
        createdAt: createdReport.created_at,
        joinedReportId,
      },
    })
  } catch (error) {
    if (client) {
      // Une erreur est survenue, on annule tout ce qui a été écrit
      await client.query('ROLLBACK').catch(() => undefined)
    }

    next(error)
  } finally {
    client?.release()
  }
})

/* -------------------------------------------------------------------------- */
/*  Ajout d'une photo                                                          */
/* -------------------------------------------------------------------------- */

// Vérifie que le signalement appartient à l'utilisateur
// avant d'accepter le fichier
async function requireReportOwner(request: Request, response: Response, next: NextFunction) {
  try {
    const reportId = request.params.id

    if (typeof reportId !== 'string' || !/^\d+$/.test(reportId)) {
      response.status(400).json({ message: 'Signalement invalide.' })
      return
    }

    const result = await pool.query<{ photo_count: string }>(
      `
        SELECT COUNT(photo.id) AS photo_count
        FROM reports AS report
        LEFT JOIN report_photos AS photo
          ON photo.report_id = report.id
        WHERE report.id = $1
          AND report.user_id = $2
        GROUP BY report.id
      `,
      [reportId, request.session.userId],
    )

    const row = result.rows[0]

    if (!row) {
      response.status(404).json({ message: 'Signalement introuvable.' })
      return
    }

    if (Number(row.photo_count) >= maximumPhotosPerReport) {
      response.status(400).json({
        message: `Un signalement peut avoir au plus ${maximumPhotosPerReport} photos.`,
      })
      return
    }

    next()
  } catch (error) {
    next(error)
  }
}

// POST /api/reports/:id/photos
// Ajoute une photo à un signalement déjà créé. L'app l'envoie juste après le signalement.
reportsRouter.post(
  '/:id/photos',
  requireReportOwner,
  (request, response, next) => {
    photoUpload.single('photo')(request, response, (error: unknown) => {
      if (error instanceof multer.MulterError) {
        response.status(400).json({
          message:
            error.code === 'LIMIT_FILE_SIZE'
              ? 'La photo est trop lourde (8 Mo au maximum).'
              : 'La photo n’a pas pu être envoyée.',
        })
        return
      }

      if (error) {
        next(error)
        return
      }

      next()
    })
  },
  async (request, response, next) => {
    const file = request.file

    if (!file) {
      return response.status(400).json({
        message: 'Aucune photo reçue. Les formats acceptés sont JPEG, PNG, WebP et HEIC.',
      })
    }

    try {
      const result = await pool.query<{ id: string }>(
        `
          INSERT INTO report_photos (report_id, file_name, mime_type, size_bytes)
          VALUES ($1, $2, $3, $4)
          RETURNING id
        `,
        [request.params.id, file.filename, file.mimetype, file.size],
      )

      return response.status(201).json({
        photo: {
          id: result.rows[0]?.id,
          url: photoUrl(file.filename),
        },
      })
    } catch (error) {
      // Supprime le fichier si son enregistrement dans la base a échoué
      unlink(file.path, () => undefined)
      next(error)
    }
  },
)

/* -------------------------------------------------------------------------- */
/*  Mes signalements                                                           */
/* -------------------------------------------------------------------------- */

type ReportSummaryRow = {
  id: string
  category_code: string
  category_name: string
  status: 'new' | 'in_progress' | 'resolved' | 'rejected'
  stress_level: number
  created_at: Date
  address_label: string | null
  zone_code: string | null
  zone_name: string | null
  context_subtype: string | null
  feature_name: string | null
  photo_count: string
  joined_report_id: string | null
}

function formatReportSummary(report: ReportSummaryRow) {
  return {
    id: report.id,
    reference: formatReference(report.id, report.created_at),
    categoryCode: report.category_code,
    categoryName: report.category_name,
    status: report.status,
    stressLevel: report.stress_level,
    createdAt: report.created_at,
    addressLabel: report.address_label,
    zoneCode: report.zone_code,
    zoneName: report.zone_name,
    contextSubtype: report.context_subtype,
    featureName: report.feature_name,
    photoCount: Number(report.photo_count),
    isJoined: report.joined_report_id !== null,
  }
}

// Requête commune pour lister des signalements avec leur catégorie,
// leur zone principale et leur nombre de photos
const reportSummarySelect = `
  SELECT
    report.id,
    report.category_code,
    category.name AS category_name,
    report.status,
    report.stress_level,
    report.created_at,
    report.address_label,
    context.zone_code,
    zone.name AS zone_name,
    context.context_subtype,
    context.feature_name,
    report.joined_report_id,
    (
      SELECT COUNT(*)
      FROM report_photos AS photo
      WHERE photo.report_id = report.id
    ) AS photo_count

  FROM reports AS report

  JOIN problem_categories AS category
    ON category.code = report.category_code

  LEFT JOIN report_zone_contexts AS context
    ON context.report_id = report.id
   AND context.is_primary = TRUE

  LEFT JOIN zone_types AS zone
    ON zone.code = context.zone_code
`

const mineQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(50),
})

// GET /api/reports/mine
// Signalements de l'utilisateur connecté, du plus récent au plus ancien,
// avec les compteurs total, en cours et résolus affichés sur l'accueil.
reportsRouter.get('/mine', async (request, response, next) => {
  try {
    const { limit } = mineQuerySchema.parse(request.query)
    const userId = request.session.userId

    const [reports, statistics] = await Promise.all([
      pool.query<ReportSummaryRow>(
        `
          ${reportSummarySelect}
          WHERE report.user_id = $1
          ORDER BY report.created_at DESC
          LIMIT $2
        `,
        [userId, limit],
      ),

      pool.query<{ total: string; open: string; resolved: string }>(
        `
          SELECT
            COUNT(*) AS total,
            COUNT(*) FILTER (WHERE status IN ('new', 'in_progress')) AS open,
            COUNT(*) FILTER (WHERE status = 'resolved') AS resolved
          FROM reports
          WHERE user_id = $1
        `,
        [userId],
      ),
    ])

    const counts = statistics.rows[0]

    return response.json({
      statistics: {
        total: Number(counts?.total ?? 0),
        open: Number(counts?.open ?? 0),
        resolved: Number(counts?.resolved ?? 0),
      },
      reports: reports.rows.map(formatReportSummary),
    })
  } catch (error) {
    next(error)
  }
})

/* -------------------------------------------------------------------------- */
/*  Carte                                                                      */
/* -------------------------------------------------------------------------- */

// Rectangle visible sur la carte, envoyé par l'app
const mapQuerySchema = z
  .object({
    minLatitude: z.coerce.number().min(-90).max(90),
    maxLatitude: z.coerce.number().min(-90).max(90),
    minLongitude: z.coerce.number().min(-180).max(180),
    maxLongitude: z.coerce.number().min(-180).max(180),
    // Filtres optionnels choisis dans l'app
    owner: z.enum(['all', 'mine']).default('all'),
    period: z.enum(['7', '30', 'all']).default('all'),
    status: z.enum(['all', 'open', 'resolved']).default('all'),
    zone: z.enum(zoneCodes).optional(),
    category: z
      .string()
      .regex(/^[a-z_]{2,60}$/)
      .optional(),
  })
  .refine(
    (area) => area.minLatitude < area.maxLatitude && area.minLongitude < area.maxLongitude,
    'La zone de la carte est invalide.',
  )

// Nombre maximum de points renvoyés pour garder la carte rapide
const maximumMapReports = 300

// Signalements de tous les citoyens dans la zone affichée, avec les filtres choisis.
// Aucune information personnelle n'est renvoyée.
// isMine dit seulement si le signalement est à l'utilisateur, pour la couleur du point.
reportsRouter.get('/map', async (request, response, next) => {
  try {
    const validation = mapQuerySchema.safeParse(request.query)

    if (!validation.success) {
      return response.status(400).json({ message: 'Les filtres de la carte sont invalides.' })
    }

    const filters = validation.data

    // On construit la liste des conditions selon les filtres reçus.
    // Les valeurs passent toujours par des paramètres $n, jamais dans le texte SQL.
    const values: unknown[] = [
      filters.minLongitude,
      filters.minLatitude,
      filters.maxLongitude,
      filters.maxLatitude,
      request.session.userId,
    ]
    const conditions = [
      "report.status <> 'rejected'",
      'report.location && ST_MakeEnvelope($1, $2, $3, $4, 4326)::GEOGRAPHY',
    ]

    if (filters.owner === 'mine') {
      conditions.push('report.user_id = $5')
    }

    if (filters.period !== 'all') {
      values.push(Number(filters.period))
      conditions.push(`report.created_at >= NOW() - ($${values.length} * INTERVAL '1 day')`)
    }

    if (filters.status === 'open') {
      conditions.push("report.status IN ('new', 'in_progress')")
    } else if (filters.status === 'resolved') {
      conditions.push("report.status = 'resolved'")
    }

    if (filters.zone) {
      values.push(filters.zone)
      conditions.push(`context.zone_code = $${values.length}`)
    }

    if (filters.category) {
      values.push(filters.category)
      conditions.push(`report.category_code = $${values.length}`)
    }

    values.push(maximumMapReports + 1)

    const result = await pool.query<{
      id: string
      latitude: number
      longitude: number
      category_code: string
      category_name: string
      zone_code: string | null
      zone_name: string | null
      stress_level: number
      status: string
      created_at: Date
      is_mine: boolean
      joined_report_id: string | null
    }>(
      `
        SELECT
          report.id,
          ST_Y(report.location::GEOMETRY) AS latitude,
          ST_X(report.location::GEOMETRY) AS longitude,
          report.category_code,
          category.name AS category_name,
          context.zone_code,
          zone.name AS zone_name,
          report.stress_level,
          report.status,
          report.created_at,
          (report.user_id = $5) AS is_mine,
          report.joined_report_id

        FROM reports AS report

        JOIN problem_categories AS category
          ON category.code = report.category_code

        LEFT JOIN report_zone_contexts AS context
          ON context.report_id = report.id
         AND context.is_primary = TRUE

        LEFT JOIN zone_types AS zone
          ON zone.code = context.zone_code

        WHERE ${conditions.join('\n          AND ')}

        ORDER BY report.created_at DESC
        LIMIT $${values.length}
      `,
      values,
    )

    // On demande un signalement de plus que la limite pour savoir s'il y en a d'autres
    const isLimited = result.rows.length > maximumMapReports
    const rows = result.rows.slice(0, maximumMapReports)

    return response.json({
      isLimited,
      reports: rows.map((report) => ({
        id: report.id,
        latitude: Number(report.latitude),
        longitude: Number(report.longitude),
        categoryCode: report.category_code,
        categoryName: report.category_name,
        zoneCode: report.zone_code,
        zoneName: report.zone_name,
        stressLevel: report.stress_level,
        status: report.status,
        createdAt: report.created_at,
        isMine: report.is_mine,
        // Signalement d'origine pour un « moi aussi », pour que l'app les regroupe en une bulle
        joinedReportId: report.joined_report_id,
      })),
    })
  } catch (error) {
    next(error)
  }
})

/* -------------------------------------------------------------------------- */
/*  Signalements proches, pour le "moi aussi"                                  */
/* -------------------------------------------------------------------------- */

// Un groupe, c'est un premier signalement et tous ceux qui l'ont rejoint.
// Les premiers signalements à moins de 25 m l'un de l'autre sont aussi réunis,
// pour que deux personnes qui ont signalé le même endroit sans se voir forment
// une seule bulle.
const groupMergeDistanceMeters = 25

const nearbyQuerySchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  // Sans catégorie, on renvoie les problèmes de toutes les catégories autour du point
  category: z.string().regex(/^[a-z_]{2,80}$/).optional(),
  radius: z.coerce.number().int().min(10).max(200).optional().default(50),
})

type NearbyGroupRow = {
  root_id: string
  category_code: string
  category_name: string
  member_ids: string[]
  latitude: number
  longitude: number
  distance_m: number
  people_count: string
  report_count: string
  average_stress: string
  last_reported_at: Date
  is_mine: boolean
  zone_name: string | null
  address_label: string | null
}

type AnswerCountRow = {
  question_code: string
  options: QuestionOption[]
  is_required: boolean
  section: string
  value: string
  answer_count: string
}

// Résumé d'une question pour un groupe : la réponse la plus donnée,
// combien de personnes l'ont choisie, et sur combien de réponses
function topAnswer(rows: AnswerCountRow[]) {
  if (rows.length === 0) {
    return null
  }

  const best = rows.reduce((top, row) =>
    Number(row.answer_count) > Number(top.answer_count) ? row : top,
  )

  return {
    label: best.options.find((option) => option.value === best.value)?.label ?? best.value,
    count: Number(best.answer_count),
  }
}

// GET /api/reports/nearby?latitude=...&longitude=...&category=...
// Groupes de signalements encore ouverts près du point. Avec category, seulement
// cette catégorie. Sans category, toutes les catégories, chacune dans ses groupes.
// On ne renvoie jamais qui a signalé, seulement des résumés.
reportsRouter.get('/nearby', async (request, response, next) => {
  try {
    const validation = nearbyQuerySchema.safeParse(request.query)

    if (!validation.success) {
      return response.status(400).json({ message: 'La position ou la catégorie est invalide.' })
    }

    const { latitude, longitude, category, radius } = validation.data

    const groups = await pool.query<NearbyGroupRow>(
      `
        WITH point AS (
          SELECT ST_SetSRID(ST_MakePoint($2, $1), 4326)::GEOGRAPHY AS location
        ),

        -- Premiers signalements ouverts de cette catégorie, assez près du point
        roots AS (
          SELECT report.id, report.location, report.created_at, report.category_code
          FROM reports AS report, point
          WHERE report.joined_report_id IS NULL
            AND ($3::TEXT IS NULL OR report.category_code = $3)
            AND report.status IN ('new', 'in_progress')
            AND ST_DWithin(report.location, point.location, $4)
        ),

        -- Réunit les premiers signalements très proches (distance en mètres, projection MTM 8)
        -- Chaque catégorie est regroupée à part : un trottoir et un lampadaire
        -- au même endroit restent deux bulles différentes
        clusters AS (
          SELECT
            id,
            location,
            created_at,
            category_code,
            category_code || ':' || ST_ClusterDBSCAN(
              ST_Transform(location::GEOMETRY, 32188),
              eps := $5,
              minpoints := 1
            ) OVER (PARTITION BY category_code) AS cluster
          FROM roots
        ),

        -- Tous les signalements de chaque groupe, "moi aussi" compris
        members AS (
          SELECT clusters.cluster, member.*
          FROM clusters
          JOIN reports AS member
            ON member.id = clusters.id
            OR member.joined_report_id = clusters.id
        ),

        -- Le plus ancien premier signalement donne la position et l'id du groupe
        group_roots AS (
          SELECT DISTINCT ON (cluster) cluster, id, location, category_code
          FROM clusters
          ORDER BY cluster, created_at
        )

        SELECT
          group_roots.id AS root_id,
          group_roots.category_code,
          category.name AS category_name,
          ARRAY_AGG(members.id::TEXT) AS member_ids,
          ST_Y(group_roots.location::GEOMETRY) AS latitude,
          ST_X(group_roots.location::GEOMETRY) AS longitude,
          ROUND(ST_Distance(group_roots.location, point.location)) AS distance_m,
          COUNT(DISTINCT members.user_id) AS people_count,
          COUNT(*) AS report_count,
          ROUND(AVG(members.stress_level), 1) AS average_stress,
          MAX(members.created_at) AS last_reported_at,
          BOOL_OR(members.user_id = $6) AS is_mine,
          (
            SELECT zone.name
            FROM report_zone_contexts AS context
            JOIN zone_types AS zone ON zone.code = context.zone_code
            WHERE context.report_id = group_roots.id AND context.is_primary
            LIMIT 1
          ) AS zone_name,
          (SELECT address_label FROM reports WHERE id = group_roots.id) AS address_label

        FROM members
        JOIN group_roots ON group_roots.cluster = members.cluster
        JOIN problem_categories AS category ON category.code = group_roots.category_code
        CROSS JOIN point
        GROUP BY group_roots.id, group_roots.location, group_roots.category_code, category.name, point.location
        ORDER BY distance_m
      `,
      [latitude, longitude, category ?? null, radius, groupMergeDistanceMeters, request.session.userId],
    )

    const allMemberIds = groups.rows.flatMap((group) => group.member_ids)

    // Réponses de tous les membres, comptées par question et par valeur.
    // Une réponse à choix multiples compte une fois pour chaque choix.
    const [answers, photos] = await Promise.all([
      allMemberIds.length === 0
        ? { rows: [] as Array<AnswerCountRow & { report_id: string }> }
        : pool.query<AnswerCountRow & { report_id: string }>(
            `
              SELECT
                answer.report_id::TEXT AS report_id,
                answer.question_code,
                question.options,
                question.is_required,
                question.section,
                value.value,
                1 AS answer_count
              FROM report_answers AS answer
              JOIN report_questions AS question
                ON question.code = answer.question_code
              CROSS JOIN LATERAL (
                SELECT JSONB_ARRAY_ELEMENTS_TEXT(answer.answer) AS value
                WHERE JSONB_TYPEOF(answer.answer) = 'array'
                UNION ALL
                SELECT answer.answer #>> '{}'
                WHERE JSONB_TYPEOF(answer.answer) = 'string'
              ) AS value
              WHERE answer.report_id = ANY($1::BIGINT[])
                AND question.answer_type <> 'boolean'
            `,
            [allMemberIds],
          ),

      // Photo la plus récente de chaque signalement
      allMemberIds.length === 0
        ? { rows: [] as Array<{ report_id: string; file_name: string; created_at: Date }> }
        : pool.query<{ report_id: string; file_name: string; created_at: Date }>(
            `
              SELECT report_id::TEXT AS report_id, file_name, created_at
              FROM report_photos
              WHERE report_id = ANY($1::BIGINT[])
              ORDER BY created_at DESC
            `,
            [allMemberIds],
          ),
    ])

    return response.json({
      radius,
      groups: groups.rows.map((group) => {
        const memberIds = new Set(group.member_ids)
        const groupAnswers = answers.rows.filter((row) => memberIds.has(row.report_id))

        // Additionne les réponses identiques
        const countByQuestion = (filter: (row: AnswerCountRow) => boolean) => {
          const counts = new Map<string, AnswerCountRow>()

          for (const row of groupAnswers.filter(filter)) {
            const key = `${row.question_code}:${row.value}`
            const current = counts.get(key)
            counts.set(
              key,
              current
                ? { ...current, answer_count: String(Number(current.answer_count) + 1) }
                : { ...row, answer_count: '1' },
            )
          }

          return [...counts.values()]
        }

        const photo = photos.rows.find((row) => memberIds.has(row.report_id))

        return {
          id: group.root_id,
          categoryCode: group.category_code,
          categoryName: group.category_name,
          latitude: Number(group.latitude),
          longitude: Number(group.longitude),
          distanceMeters: Number(group.distance_m),
          peopleCount: Number(group.people_count),
          reportCount: Number(group.report_count),
          averageStress: Number(group.average_stress),
          lastReportedAt: group.last_reported_at,
          isMine: group.is_mine,
          zoneName: group.zone_name,
          addressLabel: group.address_label,
          // Ce qui ne va pas, d'après la question principale de la catégorie
          mainProblem: topAnswer(
            countByQuestion((row) => row.section === 'category' && row.is_required),
          ),
          // Nature du stress la plus citée
          stressNature: topAnswer(countByQuestion((row) => row.question_code === 'stress_nature')),
          photoUrl: photo ? photoUrl(photo.file_name) : null,
        }
      }),
    })
  } catch (error) {
    next(error)
  }
})

/* -------------------------------------------------------------------------- */
/*  Détail d'un signalement                                                    */
/* -------------------------------------------------------------------------- */

// GET /api/reports/:id
// Détail complet d'un signalement, avec ses réponses lisibles et ses photos.
// Seul l'auteur du signalement peut le voir.
reportsRouter.get('/:id', async (request, response, next) => {
  try {
    const reportId = request.params.id

    if (!/^\d+$/.test(reportId)) {
      return response.status(400).json({ message: 'Signalement invalide.' })
    }

    const summary = await pool.query<
      ReportSummaryRow & {
        description: string | null
        latitude: number
        longitude: number
        location_source: string
      }
    >(
      `
        SELECT
          summary.*,
          report.description,
          report.location_source,
          ST_Y(report.location::GEOMETRY) AS latitude,
          ST_X(report.location::GEOMETRY) AS longitude
        FROM (
          ${reportSummarySelect}
          WHERE report.id = $1
            AND report.user_id = $2
        ) AS summary
        JOIN reports AS report
          ON report.id = summary.id
      `,
      [reportId, request.session.userId],
    )

    const report = summary.rows[0]

    if (!report) {
      return response.status(404).json({ message: 'Signalement introuvable.' })
    }

    const [answers, photos] = await Promise.all([
      pool.query<{
        code: string
        label: string
        section: string
        answer_type: string
        options: QuestionOption[]
        answer: AnswerValue
      }>(
        `
          SELECT
            question.code,
            question.label,
            question.section,
            question.answer_type,
            question.options,
            answer.answer
          FROM report_answers AS answer
          JOIN report_questions AS question
            ON question.code = answer.question_code
          WHERE answer.report_id = $1
          ORDER BY
            CASE question.section
              WHEN 'common' THEN 1
              WHEN 'zone' THEN 2
              ELSE 3
            END,
            question.display_order
        `,
        [reportId],
      ),

      pool.query<{ id: string; file_name: string }>(
        `
          SELECT id, file_name
          FROM report_photos
          WHERE report_id = $1
          ORDER BY created_at
        `,
        [reportId],
      ),
    ])

    // Remplace les valeurs techniques par leur libellé lisible
    const formattedAnswers = answers.rows.map((row) => {
      const labelOf = (value: string) =>
        row.options.find((option) => option.value === value)?.label ?? value

      let displayValue: string

      if (typeof row.answer === 'boolean') {
        displayValue = row.answer ? 'Oui' : 'Non'
      } else if (Array.isArray(row.answer)) {
        displayValue = row.answer.map(labelOf).join(', ')
      } else {
        displayValue = labelOf(row.answer)
      }

      return {
        code: row.code,
        label: row.label,
        section: row.section,
        value: row.answer,
        displayValue,
      }
    })

    return response.json({
      report: {
        ...formatReportSummary(report),
        description: report.description,
        locationSource: report.location_source,
        latitude: Number(report.latitude),
        longitude: Number(report.longitude),
        answers: formattedAnswers,
        photos: photos.rows.map((photo) => ({
          id: photo.id,
          url: photoUrl(photo.file_name),
        })),
      },
    })
  } catch (error) {
    next(error)
  }
})
