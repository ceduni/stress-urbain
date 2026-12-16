// Signalements : la liste de tous les signalements, sous forme de tableau.
// Mise en page seulement, le tableau sera rempli plus tard.

import { Card } from '../components/Card'
import { PageHeader } from '../components/PageHeader'

export function SignalementsPage() {
  return (
    <>
      <PageHeader title="Signalements" subtitle="Tous les signalements, du plus récent au plus ancien" />

      <Card title="Liste des signalements" style={{ flex: 1 }} />
    </>
  )
}
