// Connexion à la base PostgreSQL.
// Le Pool garde quelques connexions ouvertes et les réutilise pour chaque requête.
// Il lit tout seul les variables PGHOST, PGUSER, PGPASSWORD... du fichier .env.

import 'dotenv/config'
import { Pool } from 'pg'

export const pool = new Pool()

// Affiche les erreurs de connexion au lieu de faire planter le serveur
pool.on('error', (error) => {
  console.error('Erreur PostgreSQL inattendue :', error)
})

type DatabaseInformation = {
  database_name: string
  database_user: string
  postgis_version: string
}

// Vérifie que la base répond et que PostGIS est bien installé.
// Utilisée au démarrage du serveur et par la route /api/health.
export async function testDatabaseConnection() {
  const result = await pool.query<DatabaseInformation>(`
    SELECT
      current_database() AS database_name,
      current_user AS database_user,
      PostGIS_Version() AS postgis_version
  `)

  const databaseInformation = result.rows[0]

  if (!databaseInformation) {
    throw new Error('PostgreSQL n’a retourné aucune information.')
  }

  return databaseInformation
}