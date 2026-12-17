// Routes des comptes, sous /api/auth.
// Ce fichier gère l'inscription, la connexion, l'utilisateur connecté et la déconnexion.
// La connexion repose sur une session, gardée côté serveur, et un cookie côté téléphone.

import { compare, hash } from 'bcryptjs'
import { Router, type Request } from 'express'
import { z } from 'zod'

import { pool } from '../database/pool.js'

export const authRouter = Router()

// Tranches d'âge possibles, utiles plus tard pour analyser les signalements par âge
const ageGroups = [
  '18_24',
  '25_44',
  '45_64',
  '65_plus',
] as const

// Règles pour créer un compte. Le courriel est mis en minuscules
// pour éviter deux comptes avec la même adresse écrite différemment.
// Le mot de passe est limité à 72 caractères, la limite de bcrypt.
const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Le nom doit contenir au moins 2 caractères.')
    .max(120, 'Le nom est trop long.'),

  email: z
    .string()
    .trim()
    .email('L’adresse courriel est invalide.')
    .max(254)
    .transform((email) => email.toLowerCase()),

  password: z
    .string()
    .min(8, 'Le mot de passe doit contenir au moins 8 caractères.')
    .max(72, 'Le mot de passe est trop long.'),

  ageGroup: z.enum(ageGroups),
})

// Règles pour se connecter
const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email('L’adresse courriel est invalide.')
    .transform((email) => email.toLowerCase()),

  password: z.string().min(1, 'Le mot de passe est obligatoire.'),
})

type UserRow = {
  id: string
  full_name: string
  email: string
  age_group: string
  role: 'citizen' | 'urbanist'
  created_at: Date
}

type UserWithPasswordRow = UserRow & {
  password_hash: string
}

// Renvoie l'utilisateur sans son mot de passe chiffré, avec des noms en camelCase
function formatUser(user: UserRow) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    ageGroup: user.age_group,
    // citizen pour les citoyens, urbanist pour les comptes du site des urbanistes
    role: user.role,
    createdAt: user.created_at,
  }
}

// Ces trois petites fonctions transforment les méthodes de session, qui utilisent
// des callbacks, en promesses. Comme ça on peut écrire await regenerateSession(...).
function regenerateSession(request: Request) {
  return new Promise<void>((resolve, reject) => {
    request.session.regenerate((error) => {
      if (error) {
        reject(error)
        return
      }

      resolve()
    })
  })
}

function saveSession(request: Request) {
  return new Promise<void>((resolve, reject) => {
    request.session.save((error) => {
      if (error) {
        reject(error)
        return
      }

      resolve()
    })
  })
}

function destroySession(request: Request) {
  return new Promise<void>((resolve, reject) => {
    request.session.destroy((error) => {
      if (error) {
        reject(error)
        return
      }

      resolve()
    })
  })
}

// Vérifie si une erreur vient de PostgreSQL, pour lire son code
function isPostgreSQLError(
  error: unknown,
): error is { code: string } {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error
  )
}

// POST /api/auth/register
// Crée un compte. Le mot de passe est chiffré avec bcrypt avant d'être enregistré,
// on ne garde jamais le mot de passe en clair. L'utilisateur est connecté tout de suite.
authRouter.post('/register', async (request, response, next) => {
  try {
    const validation = registerSchema.safeParse(request.body)

    if (!validation.success) {
      return response.status(400).json({
        message: 'Certaines informations sont invalides.',
        errors: validation.error.flatten().fieldErrors,
      })
    }

    const { fullName, email, password, ageGroup } =
      validation.data

    const passwordHash = await hash(password, 12)

    const result = await pool.query<UserRow>(
      `
        INSERT INTO users (
          full_name,
          email,
          password_hash,
          age_group
        )
        VALUES ($1, $2, $3, $4)
        RETURNING
          id,
          full_name,
          email,
          age_group,
          role,
          created_at
      `,
      [fullName, email, passwordHash, ageGroup],
    )

    const user = result.rows[0]

    if (!user) {
      throw new Error("L’utilisateur n’a pas été créé.")
    }

    // Nouvelle session à chaque connexion, pour éviter qu'on réutilise une ancienne
    await regenerateSession(request)

    request.session.userId = user.id

    await saveSession(request)

    return response.status(201).json({
      message: 'Le compte a été créé.',
      user: formatUser(user),
    })
  } catch (error) {
    if (
      isPostgreSQLError(error) &&
      // 23505 veut dire que le courriel existe déjà (contrainte unique)
      error.code === '23505'
    ) {
      return response.status(409).json({
        message:
          'Un compte utilise déjà cette adresse courriel.',
      })
    }

    next(error)
  }
})

// POST /api/auth/login
// Vérifie le courriel et le mot de passe, puis ouvre une session.
// Le message d'erreur est le même dans les deux cas, pour ne pas révéler
// si un courriel a un compte ou non.
authRouter.post('/login', async (request, response, next) => {
  try {
    const validation = loginSchema.safeParse(request.body)

    if (!validation.success) {
      return response.status(400).json({
        message: 'Adresse courriel ou mot de passe invalide.',
      })
    }

    const { email, password } = validation.data

    const result = await pool.query<UserWithPasswordRow>(
      `
        SELECT
          id,
          full_name,
          email,
          password_hash,
          age_group,
          role,
          created_at
        FROM users
        WHERE email = $1
        LIMIT 1
      `,
      [email],
    )

    const user = result.rows[0]

    if (!user) {
      return response.status(401).json({
        message: 'Adresse courriel ou mot de passe incorrect.',
      })
    }

    // bcrypt compare le mot de passe tapé avec la version chiffrée
    const passwordIsValid = await compare(
      password,
      user.password_hash,
    )

    if (!passwordIsValid) {
      return response.status(401).json({
        message: 'Adresse courriel ou mot de passe incorrect.',
      })
    }

    await regenerateSession(request)

    request.session.userId = user.id

    await saveSession(request)

    return response.json({
      message: 'Connexion réussie.',
      user: formatUser(user),
    })
  } catch (error) {
    next(error)
  }
})

// GET /api/auth/me
// Renvoie l'utilisateur connecté. L'app l'appelle au démarrage pour savoir
// si la personne est déjà connectée. Si le compte n'existe plus, on ferme la session.
authRouter.get('/me', async (request, response, next) => {
  try {
    const userId = request.session.userId

    if (!userId) {
      return response.status(401).json({
        message: 'Vous n’êtes pas connecté.',
      })
    }

    const result = await pool.query<UserRow>(
      `
        SELECT
          id,
          full_name,
          email,
          age_group,
          role,
          created_at
        FROM users
        WHERE id = $1
        LIMIT 1
      `,
      [userId],
    )

    const user = result.rows[0]

    if (!user) {
      await destroySession(request)

      return response.status(401).json({
        message: 'Cette session n’est plus valide.',
      })
    }

    return response.json({
      user: formatUser(user),
    })
  } catch (error) {
    next(error)
  }
})

// POST /api/auth/logout
// Supprime la session dans la base et efface le cookie.
authRouter.post('/logout', async (request, response, next) => {
  try {
    await destroySession(request)

    response.clearCookie('civalert.sid')

    return response.json({
      message: 'Déconnexion réussie.',
    })
  } catch (error) {
    next(error)
  }
})