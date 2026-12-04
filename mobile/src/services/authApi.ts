// Ce fichier contient la fonction apiRequest, utilisée pour tous les appels au serveur,
// et les appels liés au compte (inscription, connexion, utilisateur, déconnexion).

export type AgeGroup = '18_24' | '25_44' | '45_64' | '65_plus'

// Structure d'un utilisateur authentifié renvoyé par l'API
export type AuthenticatedUser = {
  id: string
  fullName: string
  email: string
  ageGroup: AgeGroup
  createdAt: string
}

type RegisterInformation = {
  fullName: string
  email: string
  password: string
  ageGroup: AgeGroup
}

type LoginInformation = {
  email: string
  password: string
}

type AuthenticationResponse = {
  message: string
  user: AuthenticatedUser
}

type CurrentUserResponse = {
  user: AuthenticatedUser
}

type ApiErrorResponse = {
  message?: string
  errors?: Record<string, string[] | undefined>
}

// Adresse du serveur Express, lue dans le fichier .env (EXPO_PUBLIC_API_URL).
// Sur un téléphone, localhost désigne le téléphone lui-même, pas le Mac.
// Il faut donc y mettre l'adresse du tunnel ou du serveur en ligne.
export const apiUrl =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001'

// Erreur personnalisée contenant le statut HTTP
// et les éventuelles erreurs associées aux champs
export class ApiError extends Error {
  status: number
  fieldErrors?: Record<string, string[] | undefined>

  constructor(
    message: string,
    status: number,
    fieldErrors?: Record<string, string[] | undefined>,
  ) {
    super(message)

    this.name = 'ApiError'
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

// Fonction utilisée pour toutes les requêtes vers l'API.
// Elle ajoute l'adresse du serveur, envoie le cookie de session, lit la réponse JSON
// et transforme les erreurs en ApiError, pour que les écrans les affichent facilement.
export async function apiRequest<ResponseData>(
  path: string,
  options: RequestInit = {},
): Promise<ResponseData> {
  const headers = new Headers(options.headers)

  // Indique à Express que le corps envoyé est au format JSON.
  // Pour une photo (FormData), le téléphone choisit lui-même le bon format.
  if (typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response

  try {
    response = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers,

      // Sur iOS et Android, le cookie de session est conservé
      // automatiquement par le système, comme dans un navigateur
      credentials: 'include',
    })
  } catch {
    // fetch échoue seulement si le serveur est injoignable (réseau, tunnel fermé...)
    throw new ApiError(
      'Impossible de joindre le serveur. Vérifie que l’API est lancée et que l’adresse du fichier .env est correcte.',
      0,
    )
  }

  const data = (await response.json().catch(() => ({}))) as
    | ResponseData
    | ApiErrorResponse

  if (!response.ok) {
    const errorData = data as ApiErrorResponse

    throw new ApiError(
      errorData.message ?? 'Une erreur est survenue.',
      response.status,
      errorData.errors,
    )
  }

  return data as ResponseData
}

// Crée un compte, la personne est connectée tout de suite
export function register(information: RegisterInformation) {
  return apiRequest<AuthenticationResponse>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(information),
  })
}

// Connexion avec courriel et mot de passe
export function login(information: LoginInformation) {
  return apiRequest<AuthenticationResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(information),
  })
}

// Demande qui est connecté. Renvoie une erreur 401 si personne ne l'est.
export function getCurrentUser() {
  return apiRequest<CurrentUserResponse>('/api/auth/me')
}

// Déconnexion, le serveur supprime la session
export function logout() {
  return apiRequest<{ message: string }>('/api/auth/logout', {
    method: 'POST',
  })
}
