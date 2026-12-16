// Carte : la carte des signalements à gauche, le détail du lieu choisi à droite.
// Mise en page seulement, la carte n'est pas encore ajoutée.

import { Card } from '../components/Card'
import { PageHeader } from '../components/PageHeader'

export function CartePage() {
  return (
    <>
      <PageHeader
        title="Carte des signalements"
        subtitle="Les signalements proches seront regroupés sur la carte"
      />

      <div className="map-layout">
        <Card title="Carte" style={{ flex: 1 }} />
        <Card title="Lieu sélectionné" style={{ width: 330 }} />
      </div>
    </>
  )
}
