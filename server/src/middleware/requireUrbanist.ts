// Middleware qui réserve une route aux urbanistes connectés.
// 401 si personne n'est connecté, 403 si le compte connecté est un compte citoyen.

import type { NextFunction, Request, Response } from 'express'

import { pool } from '../database/pool.js'

export async function requireUrbanist(request: Request, response: Response, next: NextFunction) {
  const userId = request.session.userId

  if (!userId) {
    response.status(401).json({ message: 'Vous devez être connecté.' })
    return
  }

  try {
    // On relit le rôle dans la base à chaque fois : si un accès est retiré,
    // il ne fonctionne plus immédiatement, même avec une session déjà ouverte.
    const result = await pool.query<{ role: string }>('SELECT role FROM users WHERE id = $1', [userId])

    if (result.rows[0]?.role !== 'urbanist') {
      response.status(403).json({ message: 'Ce compte n’a pas accès au site des urbanistes.' })
      return
    }

    next()
  } catch (error) {
    next(error)
  }
}
