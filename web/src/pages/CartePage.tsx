// Carte : un point par signalement sur une carte de Montréal, coloré selon le stress.
// En cliquant sur un point, le détail du signalement s'affiche dans le panneau de droite.
// Aucun calcul : chaque point est un signalement tel qu'il est dans la base.

import 'leaflet/dist/leaflet.css'

import { useEffect, useState } from 'react'
import { CircleMarker, MapContainer, TileLayer } from 'react-leaflet'

import { PageHeader } from '../components/PageHeader'
import { StatusPill } from '../components/StatusPill'
import { StressCell, stressColors, stressNames } from '../components/StressCell'
import { ApiError, getMapReports, type MapReport } from '../services/api'

// Centre de Montréal, utilisé à l'ouverture de la carte
const montrealCenter: [number, number] = [45.5019, -73.5674]

const dateFormat = new Intl.DateTimeFormat('fr-CA', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export function CartePage() {
  const [reports, setReports] = useState<MapReport[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    getMapReports()
      .then((response) => setReports(response.reports))
      .catch((error) =>
        setErrorMessage(error instanceof ApiError ? error.message : 'Erreur inattendue.'),
      )
  }, [])

  const selected = reports.find((report) => report.id === selectedId) ?? null

  return (
    <>
      <PageHeader
        title="Carte des signalements"
        subtitle="Chaque point est un signalement. Sa couleur montre le niveau de stress."
      />

      <div className="map-layout">
        <section className="card map-card">
          <MapContainer center={montrealCenter} zoom={12} className="map">
            {/* Fond de carte OpenStreetMap, avec la mention obligatoire de la source */}
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {reports.map((report) => {
              const isSelected = report.id === selectedId

              return (
                <CircleMarker
                  key={report.id}
                  center={[report.latitude, report.longitude]}
                  radius={isSelected ? 12 : 8}
                  pathOptions={{
                    color: isSelected ? '#0E1B3C' : '#FFFFFF',
                    weight: isSelected ? 3 : 2,
                    fillColor: stressColors[report.stressLevel],
                    fillOpacity: 0.95,
                  }}
                  eventHandlers={{ click: () => setSelectedId(report.id) }}
                />
              )
            })}
          </MapContainer>

          {/* Légende des couleurs, en bas à gauche de la carte */}
          <div className="map-legend">
            <span className="map-legend-title">Stress</span>
            {[1, 2, 3, 4, 5].map((level) => (
              <span key={level} className="map-legend-item" title={stressNames[level]}>
                <span className="stress-dot" style={{ background: stressColors[level] }} />
                {level}
              </span>
            ))}
          </div>

          {errorMessage && <div className="map-error">{errorMessage}</div>}
        </section>

        {/* Panneau de droite : détail du signalement choisi */}
        <aside className="card map-panel">
          {selected ? (
            <>
              <p className="card-hint">Signalement sélectionné</p>
              <h2 className="map-panel-title">
                {selected.categoryName}
                {selected.isJoined && <span className="joined">Moi aussi</span>}
              </h2>
              <p className="card-hint">#{selected.reference}</p>

              <dl className="details">
                <dt>Date</dt>
                <dd>{dateFormat.format(new Date(selected.createdAt))}</dd>
                <dt>Zone</dt>
                <dd>{selected.zoneName ?? '—'}</dd>
                <dt>Lieu</dt>
                <dd>{selected.place ?? '—'}</dd>
                <dt>Stress</dt>
                <dd>
                  <StressCell level={selected.stressLevel} />
                </dd>
                <dt>Statut</dt>
                <dd>
                  <StatusPill status={selected.status} />
                </dd>
              </dl>
            </>
          ) : (
            <div className="map-panel-empty">
              Cliquez sur un point de la carte pour voir le signalement.
              <span>{reports.length} signalements affichés</span>
            </div>
          )}
        </aside>
      </div>
    </>
  )
}
