// Appels au serveur pour les zones (étapes 2 et 3 du signalement)

import { apiRequest } from './authApi'

export type ContextSubtype = 'all' | 'bus' | 'metro_rail'

// Une zone trouvée autour du point, par exemple une école à 12 m
export type ZoneContext = {
  rank: number
  zoneCode: string
  zoneName: string
  contextSubtype: ContextSubtype
  isPrimary: boolean
  featureName: string | null
  distanceM: number
  osm: {
    elementType: string
    id: string
    key: string
    value: string
    tags: Record<string, string>
  }
}

export type ZoneDetectionResponse = {
  location: {
    latitude: number
    longitude: number
  }
  radiusM: number
  detectionMethod: 'local_osm_postgis'
  primaryContext: ZoneContext | null
  secondaryContexts: ZoneContext[]
}

// Envoie le point GPS et reçoit la zone principale et les zones secondaires
export function detectZones(information: {
  latitude: number
  longitude: number
  radiusM?: number
}) {
  return apiRequest<ZoneDetectionResponse>('/api/zones/detect', {
    method: 'POST',
    body: JSON.stringify(information),
  })
}

export type ProblemCategory = {
  code: string
  name: string
  description: string
  displayOrder: number
}

type ZoneCategoriesResponse = {
  zoneCode: string
  contextSubtype: ContextSubtype
  categories: ProblemCategory[]
}

// Récupère les catégories de problèmes possibles pour une zone
export function getZoneCategories(
  zoneCode: string,
  contextSubtype: ContextSubtype,
  signal?: AbortSignal,
) {
  const parameters = new URLSearchParams({ subtype: contextSubtype })

  return apiRequest<ZoneCategoriesResponse>(
    `/api/zones/${zoneCode}/categories?${parameters.toString()}`,
    { signal },
  )
}
