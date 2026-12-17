// Appels au serveur pour les signalements (routes /api/reports).
// On y trouve aussi les types partagés par les écrans et quelques fonctions d'affichage.

import { apiRequest, apiUrl } from './authApi'
import type { ContextSubtype } from './zoneApi'

export type QuestionOption = {
  value: string
  label: string
}

// Une question du formulaire, telle que le serveur l'envoie.
// answerType dit comment l'afficher, choix unique, choix multiple ou oui/non.
export type ReportQuestion = {
  code: string
  section: 'common' | 'zone' | 'category'
  label: string
  helpText: string | null
  answerType: 'single' | 'multiple' | 'boolean'
  options: QuestionOption[]
  required: boolean
}

export type AnswerValue = string | string[] | boolean

export type ReportStatus = 'new' | 'in_progress' | 'resolved' | 'rejected'

// Résumé d'un signalement, utilisé dans les listes (accueil, historique)
export type ReportSummary = {
  id: string
  reference: string
  categoryCode: string
  categoryName: string
  status: ReportStatus
  stressLevel: number
  createdAt: string
  addressLabel: string | null
  zoneCode: string | null
  zoneName: string | null
  contextSubtype: ContextSubtype | null
  featureName: string | null
  photoCount: number
  // Vrai pour un "moi aussi", qui rejoint le signalement de quelqu'un d'autre
  isJoined: boolean
}

// Signalement complet, pour l'écran de détail
export type ReportDetail = ReportSummary & {
  description: string | null
  locationSource: string
  latitude: number
  longitude: number
  answers: Array<{
    code: string
    label: string
    section: string
    displayValue: string
  }>
  photos: Array<{ id: string; url: string }>
}

// Point affiché sur la carte. Pas d'information personnelle, juste isMine.
export type MapReport = {
  id: string
  latitude: number
  longitude: number
  categoryCode: string
  categoryName: string
  zoneCode: string | null
  zoneName: string | null
  stressLevel: number
  status: ReportStatus
  createdAt: string
  isMine: boolean
  // Pour un « moi aussi », le signalement d'origine qu'il a rejoint
  joinedReportId: string | null
}

// Filtres de la carte. Une valeur absente veut dire "pas de filtre".
export type MapFilters = {
  owner: 'all' | 'mine'
  period: '7' | '30' | 'all'
  status: 'all' | 'open' | 'resolved'
  zone: string | null
  category: string | null
}

export const defaultMapFilters: MapFilters = {
  owner: 'all',
  period: 'all',
  status: 'all',
  zone: null,
  category: null,
}

// Ce que l'app envoie au serveur pour créer un signalement
export type NewReport = {
  categoryCode: string
  stressLevel: number
  description: string | null
  location: {
    latitude: number
    longitude: number
    accuracy: number | null
    source: 'geolocation' | 'manual' | 'address'
    addressLabel: string | null
  }
  selectedContext: {
    zoneCode: string
    contextSubtype: ContextSubtype
    selectionMethod: 'osm' | 'manual'
    osmElementType: string | null
    osmId: string | null
  }
  answers: Record<string, AnswerValue>
  // Rempli seulement pour un "moi aussi"
  joinedReportId?: string | null
}

// Un groupe de signalements du même problème, tout près du point choisi.
// On ne reçoit jamais qui a signalé, seulement des résumés.
export type NearbyGroup = {
  id: string
  categoryCode: string
  categoryName: string
  latitude: number
  longitude: number
  distanceMeters: number
  peopleCount: number
  reportCount: number
  averageStress: number
  lastReportedAt: string
  // Vrai si j'ai déjà signalé ce problème (moi ou un de mes "moi aussi")
  isMine: boolean
  zoneName: string | null
  addressLabel: string | null
  mainProblem: { label: string; count: number } | null
  stressNature: { label: string; count: number } | null
  photoUrl: string | null
}

// Groupes ouverts à moins de 50 m du point. Avec une catégorie, seulement
// celle-là. Sans catégorie (null), tous les problèmes autour du point.
export function getNearbyGroups(
  point: { latitude: number; longitude: number },
  categoryCode: string | null,
  signal?: AbortSignal,
) {
  const parameters = new URLSearchParams({
    latitude: String(point.latitude),
    longitude: String(point.longitude),
  })
  if (categoryCode) {
    parameters.set('category', categoryCode)
  }

  return apiRequest<{ radius: number; groups: NearbyGroup[] }>(
    `/api/reports/nearby?${parameters.toString()}`,
    { signal },
  )
}

// Récupère les questions adaptées à la zone et à la catégorie choisies
export function getReportQuestions(
  zoneCode: string,
  categoryCode: string,
  signal?: AbortSignal,
) {
  const parameters = new URLSearchParams({ zone: zoneCode, category: categoryCode })

  return apiRequest<{ questions: ReportQuestion[] }>(
    `/api/reports/questions?${parameters.toString()}`,
    { signal },
  )
}

// Envoie le signalement. Le serveur renvoie son id et sa référence (SIG-2026-0042).
export function createReport(report: NewReport) {
  return apiRequest<{
    report: { id: string; reference: string; createdAt: string; joinedReportId: string | null }
  }>(
    '/api/reports',
    {
      method: 'POST',
      body: JSON.stringify(report),
    },
  )
}

// Envoie une photo pour un signalement déjà créé.
// On utilise FormData, le format des formulaires avec fichier.
export function uploadReportPhoto(
  reportId: string,
  photo: { uri: string; mimeType: string; fileName: string },
) {
  const formData = new FormData()

  // React Native accepte un objet { uri, name, type } pour envoyer un fichier
  formData.append('photo', {
    uri: photo.uri,
    name: photo.fileName,
    type: photo.mimeType,
  } as unknown as Blob)

  return apiRequest<{ photo: { id: string; url: string } }>(
    `/api/reports/${reportId}/photos`,
    {
      method: 'POST',
      body: formData,
    },
  )
}

// Mes signalements et les compteurs affichés sur l'accueil
export function getMyReports(limit = 50) {
  return apiRequest<{
    statistics: { total: number; open: number; resolved: number }
    reports: ReportSummary[]
  }>(`/api/reports/mine?limit=${limit}`)
}

// Détail d'un de mes signalements
export function getReport(reportId: string) {
  return apiRequest<{ report: ReportDetail }>(`/api/reports/${reportId}`)
}

// Signalements dans le rectangle visible sur la carte, avec les filtres choisis.
// isLimited est vrai quand il y en a trop, il faut alors zoomer pour tout voir.
export function getMapReports(
  area: {
    minLatitude: number
    maxLatitude: number
    minLongitude: number
    maxLongitude: number
  },
  filters: MapFilters = defaultMapFilters,
  signal?: AbortSignal,
) {
  const parameters = new URLSearchParams({
    minLatitude: String(area.minLatitude),
    maxLatitude: String(area.maxLatitude),
    minLongitude: String(area.minLongitude),
    maxLongitude: String(area.maxLongitude),
    owner: filters.owner,
    period: filters.period,
    status: filters.status,
  })

  if (filters.zone) {
    parameters.set('zone', filters.zone)
  }
  if (filters.category) {
    parameters.set('category', filters.category)
  }

  return apiRequest<{ isLimited: boolean; reports: MapReport[] }>(
    `/api/reports/map?${parameters.toString()}`,
    { signal },
  )
}

// Adresse complète d'une photo enregistrée sur le serveur
export function photoUri(url: string) {
  return `${apiUrl}${url}`
}

// Texte et couleurs de chaque statut, pour les petites étiquettes
export const statusLabels: Record<ReportStatus, string> = {
  new: 'Nouveau',
  in_progress: 'En cours',
  resolved: 'Résolu',
  rejected: 'Refusé',
}

export const statusColors: Record<ReportStatus, { background: string; text: string }> = {
  new: { background: '#E8F1FC', text: '#2F5DA8' },
  in_progress: { background: '#FFF2D8', text: '#E89A00' },
  resolved: { background: '#E9EEF8', text: '#61728C' },
  rejected: { background: '#EEF0F3', text: '#8A99AF' },
}

// Date relative courte, comme dans la maquette (il y a 4 h, il y a 3 j...).
// Après 30 jours, on affiche la date complète.
export function formatRelativeDate(isoDate: string) {
  const elapsedMinutes = Math.max(0, (Date.now() - new Date(isoDate).getTime()) / 60000)

  if (elapsedMinutes < 1) {
    return 'à l’instant'
  }
  if (elapsedMinutes < 60) {
    return `il y a ${Math.floor(elapsedMinutes)} min`
  }
  if (elapsedMinutes < 60 * 24) {
    return `il y a ${Math.floor(elapsedMinutes / 60)} h`
  }
  if (elapsedMinutes < 60 * 24 * 30) {
    return `il y a ${Math.floor(elapsedMinutes / (60 * 24))} j`
  }

  return new Date(isoDate).toLocaleDateString('fr-CA')
}
