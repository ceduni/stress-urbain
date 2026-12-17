// Fonctions qui appellent le serveur CivAlert.
// Les adresses commencent par /api : en développement, Vite les transmet au serveur.

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}

// Envoie une requête et renvoie la réponse en JSON, ou lance une ApiError.
// credentials: 'include' envoie le cookie de session, pour que le serveur sache qui est connecté.
async function apiRequest<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response

  try {
    response = await fetch(path, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers: options.body ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError('Impossible de joindre le serveur. Est-il lancé ?', 0)
  }

  const body = await response.json().catch(() => null)

  if (!response.ok) {
    throw new ApiError(body?.message ?? 'Le serveur a renvoyé une erreur.', response.status)
  }

  return body as T
}

/* Filtres communs à toutes les pages */

export type Filters = {
  periode: 'tout' | '7j' | '30j' | '3m' | '12m'
  categorie: string
  zone: string
  statut: 'tous' | 'ouvert' | 'new' | 'in_progress' | 'resolved' | 'rejected'
}

export const defaultFilters: Filters = { periode: 'tout', categorie: '', zone: '', statut: 'tous' }

// Transforme les filtres en paramètres d'adresse, par exemple periode=30j&categorie=lighting
function filtersQuery(filters: Filters) {
  const params = new URLSearchParams()
  if (filters.periode !== 'tout') params.set('periode', filters.periode)
  if (filters.categorie) params.set('categorie', filters.categorie)
  if (filters.zone) params.set('zone', filters.zone)
  if (filters.statut !== 'tous') params.set('statut', filters.statut)
  return params.toString()
}

export type FilterOption = { code: string; name: string }

// Listes des types de problème et des types de lieu, pour les menus des filtres
export function getFilterOptions() {
  return apiRequest<{ categories: FilterOption[]; zones: FilterOption[] }>('/api/urbaniste/options')
}

// Vérifie que le serveur et la base de données répondent
export function getServerHealth() {
  return apiRequest<{ status: string; message: string }>('/api/health')
}

export type ReportStatus = 'new' | 'in_progress' | 'resolved' | 'rejected'

// Un signalement à l'intérieur d'un groupe, avec son propre niveau de stress
export type GroupMember = {
  id: string
  reference: string
  createdAt: string
  stressLevel: number
  isJoined: boolean
}

// Un groupe = un signalement d'origine et tous les « moi aussi » qui l'ont rejoint
export type ReportGroup = {
  id: string
  reference: string
  createdAt: string
  firstReportedAt: string
  lastReportedAt: string
  categoryName: string
  zoneName: string | null
  place: string | null
  status: ReportStatus
  latitude: number
  longitude: number
  // Nombre de problèmes différents réunis au même endroit (1 pour un simple groupe)
  problemCount: number
  reportCount: number
  peopleCount: number
  averageStress: number
  members: GroupMember[]
}

export type ReportListResponse = {
  total: number
  reportTotal: number
  page: number
  limit: number
  groups: ReportGroup[]
}

// Groupes de signalements, page par page, du plus récemment signalé au plus ancien
export function getReports(page: number, limit: number, filters: Filters) {
  return apiRequest<ReportListResponse>(
    `/api/urbaniste/signalements?page=${page}&limit=${limit}&${filtersQuery(filters)}`,
  )
}

// Lieux pour la carte : les groupes proches du même problème sont réunis en un seul point
export function getMapGroups(filters: Filters) {
  return apiRequest<{ groups: ReportGroup[] }>(`/api/urbaniste/carte?${filtersQuery(filters)}`)
}

/* Connexion des urbanistes */

export type User = {
  id: string
  fullName: string
  email: string
  role: 'citizen' | 'urbanist'
}

// Personne connectée, ou erreur 401 si personne ne l'est
export function getCurrentUser() {
  return apiRequest<{ user: User }>('/api/auth/me')
}

export function login(email: string, password: string) {
  return apiRequest<{ user: User }>('/api/auth/login', { method: 'POST', body: { email, password } })
}

export function logout() {
  return apiRequest<{ message: string }>('/api/auth/logout', { method: 'POST' })
}

/* Chiffres clés de la Vue d'ensemble */

export type Summary = {
  reportCount: number
  citizenCount: number
  averageStress: number | null
  highStressPercent: number | null
}

export function getSummary(filters: Filters) {
  return apiRequest<Summary>(`/api/urbaniste/resume?${filtersQuery(filters)}`)
}

/* Données des graphes de la Vue d'ensemble */

export type AverageByGroup = {
  name: string
  reportCount: number
  averageStress: number
}

export type ChartsData = {
  weekly: { weekStart: string; reportCount: number }[]
  stressLevels: { level: number; reportCount: number }[]
  byCategory: AverageByGroup[]
  byZone: AverageByGroup[]
}

export function getCharts(filters: Filters) {
  return apiRequest<ChartsData>(`/api/urbaniste/graphes?${filtersQuery(filters)}`)
}

/* Score de priorité */

export type PriorityLevel = 'critical' | 'serious' | 'moderate' | 'low'

// Un lieu avec un problème ouvert, son score sur 25 et le détail des 5 facteurs
export type Priority = ReportGroup & {
  sensitiveDistanceM: number | null
  factors: {
    frequency: number
    intensity: number
    persistence: number
    vulnerability: number
    proximity: number
  }
  score: number
  level: PriorityLevel
}

export function getPriorities(filters: Filters) {
  return apiRequest<{ total: number; priorities: Priority[] }>(`/api/urbaniste/priorites?${filtersQuery(filters)}`)
}
