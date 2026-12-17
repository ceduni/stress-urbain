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

// Vérifie que le serveur et la base de données répondent
export function getServerHealth() {
  return apiRequest<{ status: string; message: string }>('/api/health')
}

export type ReportStatus = 'new' | 'in_progress' | 'resolved' | 'rejected'

export type ReportListItem = {
  id: string
  reference: string
  createdAt: string
  categoryName: string
  zoneName: string | null
  place: string | null
  stressLevel: number
  status: ReportStatus
  isJoined: boolean
}

export type ReportListResponse = {
  total: number
  page: number
  limit: number
  reports: ReportListItem[]
}

// Liste des signalements, page par page, du plus récent au plus ancien
export function getReports(page: number, limit: number) {
  return apiRequest<ReportListResponse>(`/api/urbaniste/signalements?page=${page}&limit=${limit}`)
}

export type MapReport = ReportListItem & {
  latitude: number
  longitude: number
}

// Signalements avec leur position, pour la carte
export function getMapReports() {
  return apiRequest<{ reports: MapReport[] }>('/api/urbaniste/carte')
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

export function getSummary() {
  return apiRequest<Summary>('/api/urbaniste/resume')
}
