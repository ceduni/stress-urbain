// Regroupe les signalements de la carte en bulles, comme dans la page Nouveau signalement :
//   1. un « moi aussi » rejoint la bulle de son signalement d'origine
//   2. les bulles du même type de problème à moins de 25 m sont réunies
// Le serveur ne renvoie aucune information personnelle : on compte des signalements,
// pas des personnes.

import type { MapReport, ReportStatus } from './reportApi'

export type MapGroup = {
  // Identifiant du signalement le plus ancien de la bulle
  id: string
  latitude: number
  longitude: number
  categoryCode: string
  categoryName: string
  zoneName: string | null
  reports: MapReport[]
  averageStress: number
  // Statut du signalement le plus récent
  status: ReportStatus
  lastCreatedAt: string
  // Vrai si au moins un signalement de la bulle est à moi
  isMine: boolean
  // Mon signalement dans la bulle, pour le lien « Voir le détail »
  myReportId: string | null
}

// Distance maximale pour réunir deux bulles du même problème
const mergeDistanceMeters = 25

// Distance en mètres entre deux points (formule de haversine)
function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const earthRadius = 6371000
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180
  const latitudeDelta = toRadians(b.latitude - a.latitude)
  const longitudeDelta = toRadians(b.longitude - a.longitude)
  const h =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(longitudeDelta / 2) ** 2
  return 2 * earthRadius * Math.asin(Math.sqrt(h))
}

// Centre d'une liste de signalements
function center(reports: MapReport[]) {
  return {
    latitude: reports.reduce((sum, report) => sum + report.latitude, 0) / reports.length,
    longitude: reports.reduce((sum, report) => sum + report.longitude, 0) / reports.length,
  }
}

export function groupMapReports(reports: MapReport[]): MapGroup[] {
  // 1. Un groupe par signalement d'origine (le « moi aussi » va avec son origine)
  const byOrigin = new Map<string, MapReport[]>()
  for (const report of reports) {
    const originId = report.joinedReportId ?? report.id
    byOrigin.set(originId, [...(byOrigin.get(originId) ?? []), report])
  }

  // 2. On réunit les groupes du même problème à moins de 25 m, du plus ancien au plus récent
  const origins = [...byOrigin.values()].sort(
    (a, b) => new Date(a[0]!.createdAt).getTime() - new Date(b[0]!.createdAt).getTime(),
  )
  const bubbles: MapReport[][] = []

  for (const group of origins) {
    const groupCenter = center(group)
    const bubble = bubbles.find(
      (candidate) =>
        candidate[0]!.categoryCode === group[0]!.categoryCode &&
        distanceMeters(center(candidate), groupCenter) <= mergeDistanceMeters,
    )

    if (bubble) {
      bubble.push(...group)
    } else {
      bubbles.push([...group])
    }
  }

  return bubbles.map((bubbleReports) => {
    const sorted = [...bubbleReports].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    )
    const oldest = sorted[0]!
    const newest = sorted[sorted.length - 1]!
    const mine = sorted.find((report) => report.isMine) ?? null

    return {
      id: oldest.id,
      ...center(sorted),
      categoryCode: oldest.categoryCode,
      categoryName: oldest.categoryName,
      zoneName: oldest.zoneName,
      reports: sorted,
      averageStress: sorted.reduce((sum, report) => sum + report.stressLevel, 0) / sorted.length,
      status: newest.status,
      lastCreatedAt: newest.createdAt,
      isMine: mine !== null,
      myReportId: mine?.id ?? null,
    }
  })
}
