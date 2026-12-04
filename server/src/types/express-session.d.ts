// Dit à TypeScript que nos sessions peuvent contenir l'id de l'utilisateur connecté.
// Sans ce fichier, request.session.userId donnerait une erreur de type.

import 'express-session'

declare module 'express-session' {
  interface SessionData {
    userId: string
  }
}