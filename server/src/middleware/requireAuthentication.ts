// Middleware qui protège les routes privées.
// On le met devant une route pour la réserver aux utilisateurs connectés.
// Si la session n'a pas d'utilisateur, on répond 401 et la route ne s'exécute pas.

import type {
  NextFunction,
  Request,
  Response,
} from 'express'

export function requireAuthentication(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  if (!request.session.userId) {
    response.status(401).json({
      message: 'Vous devez être connecté.',
    })

    return
  }

  next()
}