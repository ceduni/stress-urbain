// Brouillon du signalement en cours.
// La page de signalement ajoute ici le point, la zone, la catégorie et, pour un
// "moi aussi", le groupe rejoint. L'écran du formulaire envoie ensuite le tout au serveur.
// On le garde en mémoire tant que l'app est ouverte. Il est vidé après l'envoi.

import type { NearbyGroup } from './reportApi'
import type {
  ContextSubtype,
  ProblemCategory,
  ZoneContext,
  ZoneDetectionResponse,
} from './zoneApi'

export type LocationSource = 'geolocation' | 'manual' | 'address'

// Le point choisi à l'étape 1, avec la façon dont il a été choisi
export type SelectedLocation = {
  latitude: number
  longitude: number
  accuracy: number | null
  source: LocationSource
  addressLabel: string | null
}

// La zone choisie à l'étape 2, détectée par OSM ou choisie à la main
export type ChosenContext = {
  zoneCode: string
  zoneName: string
  contextSubtype: ContextSubtype
  selectionMethod: 'osm' | 'manual'
  distanceM: number | null
  featureName: string | null
  // Élément OpenStreetMap qui a permis de détecter la zone
  osmElementType: string | null
  osmId: string | null
}

export type ReportDraft = {
  location: SelectedLocation | null
  detection: ZoneDetectionResponse | null
  detectedContexts: ZoneContext[]
  selectedContext: ChosenContext | null
  selectedCategory: ProblemCategory | null
  // Groupe rejoint avec "moi aussi". Vide pour un nouveau signalement.
  joinedGroup: NearbyGroup | null
}

const emptyDraft: ReportDraft = {
  location: null,
  detection: null,
  detectedContexts: [],
  selectedContext: null,
  selectedCategory: null,
  joinedGroup: null,
}

// Le brouillon lui-même, partagé par tous les écrans du signalement
let currentDraft: ReportDraft = { ...emptyDraft }

export function getReportDraft() {
  return currentDraft
}

// Ajoute ou remplace une partie du brouillon, sans toucher au reste
export function updateReportDraft(changes: Partial<ReportDraft>) {
  currentDraft = { ...currentDraft, ...changes }
}

export function clearReportDraft() {
  currentDraft = { ...emptyDraft }
}

// Résumé du dernier signalement envoyé, affiché sur l'écran de confirmation
export type SubmittedReport = {
  id: string
  reference: string
  categoryName: string
  zoneName: string
  place: string | null
  photoError: string | null
  // Pour un "moi aussi", combien de personnes signalent maintenant ce problème
  joinedPeopleCount: number | null
}

let lastSubmittedReport: SubmittedReport | null = null

export function setLastSubmittedReport(report: SubmittedReport) {
  lastSubmittedReport = report
}

export function getLastSubmittedReport() {
  return lastSubmittedReport
}
