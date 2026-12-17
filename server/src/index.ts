// Point d'entrée du serveur CivAlert.
// Ce fichier configure Express, la sécurité, les sessions et les routes de l'API,
// puis démarre le serveur une fois la connexion à PostgreSQL vérifiée.

import 'dotenv/config'

import { authRouter } from './routes/auth.js'
import connectPgSimple from 'connect-pg-simple'
import cors from 'cors'
import express, {
  type NextFunction,
  type Request,
  type Response,
} from 'express'
import session from 'express-session'
import helmet from 'helmet'

import {
  pool,
  testDatabaseConnection,
} from './database/pool.js'
import { zonesRouter } from './routes/zones.js'
import { addressesRouter } from './routes/addresses.js'
import { reportsRouter, uploadsDirectory } from './routes/reports.js'
import { urbanisteRouter } from './routes/urbaniste.js'


const app = express()

// Réglages lus dans le fichier .env, avec une valeur par défaut si absents
const port = Number(process.env.PORT ?? 3001)
const clientOrigin =
  process.env.CLIENT_ORIGIN ?? 'http://localhost:5173'

// Clé secrète qui signe le cookie de session. Le serveur refuse de démarrer sans elle.
const sessionSecret = process.env.SESSION_SECRET

if (!sessionSecret) {
  throw new Error(
    'La variable SESSION_SECRET est absente du fichier .env.',
  )
}

const PostgreSQLSessionStore = connectPgSimple(session)

// Ajoute des en-têtes HTTP de sécurité à toutes les réponses
app.use(helmet())

// Autorise le client web à appeler l'API en envoyant son cookie de session
app.use(
  cors({
    origin: clientOrigin,
    credentials: true,
  }),
)

// Lit le corps des requêtes envoyé en JSON
app.use(express.json())

// Sessions de connexion, stockées dans la table user_sessions de PostgreSQL.
// Le téléphone garde seulement un cookie civalert.sid, valable 7 jours.
app.use(
  session({
    name: 'civalert.sid',

    store: new PostgreSQLSessionStore({
      pool,
      tableName: 'user_sessions',
      createTableIfMissing: true,
    }),

    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,

    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  }),
)

// Routes de l'API, chaque groupe est dans son propre fichier du dossier routes
app.use('/api/auth', authRouter)
app.use('/api/zones', zonesRouter)
app.use('/api/addresses', addressesRouter)
app.use('/api/reports', reportsRouter)
app.use('/api/urbaniste', urbanisteRouter)

// Photos des signalements, servies depuis le dossier uploads.
// Leur nom est aléatoire, ce qui empêche de deviner l'adresse d'une photo.
app.use(
  '/uploads',
  express.static(uploadsDirectory, {
    maxAge: '7d',
    setHeaders: (response) => {
      // Permet d'afficher les photos dans l'application malgré helmet
      response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    },
  }),
  (_request: Request, response: Response) => {
    response.status(404).json({ message: 'Photo introuvable.' })
  },
)

// Route de test, pour vérifier que le serveur et la base fonctionnent
app.get('/api/health', async (_request, response, next) => {
  try {
    const database = await testDatabaseConnection()

    response.json({
      status: 'ok',
      message: 'Le serveur CivAlert fonctionne.',
      database,
    })
  } catch (error) {
    next(error)
  }
})

// Gestion des erreurs non prévues. On garde le détail dans la console
// et on renvoie un message général, sans exposer d'informations internes.
app.use(
  (
    error: unknown,
    _request: Request,
    response: Response,
    _next: NextFunction,
  ) => {
    console.error(error)

    response.status(500).json({
      status: 'error',
      message: 'Une erreur interne est survenue.',
    })
  },
)

// Teste la base avant d'écouter les requêtes.
// Si PostgreSQL ne répond pas, on arrête tout avec un message clair.
async function startServer() {
  try {
    const database = await testDatabaseConnection()

    console.log(
      `PostgreSQL connecté : ${database.database_name}`,
    )

    app.listen(port, () => {
      console.log(`API CivAlert : http://localhost:${port}`)
    })
  } catch (error) {
    console.error(
      'Impossible de démarrer le serveur CivAlert :',
      error,
    )

    process.exit(1)
  }
}

void startServer()