// Carte : un point par lieu, sur une carte de Montréal. Un lieu réunit les signalements
// du même type de problème à moins de 25 m les uns des autres, « moi aussi » compris.
// La couleur suit le stress moyen, et le chiffre au centre montre le nombre de personnes.
// En cliquant sur un point, le détail du lieu s'affiche dans le panneau de droite.

import 'leaflet/dist/leaflet.css'

import L from 'leaflet'
import { useEffect, useState } from 'react'
import { MapContainer, Marker, TileLayer } from 'react-leaflet'

import { FilterBar } from '../components/FilterBar'
import { useFilters } from '../components/FiltersContext'
import { PageHeader } from '../components/PageHeader'
import { StatusPill } from '../components/StatusPill'
import { AverageStressCell, StressCell, stressColors, stressNames } from '../components/StressCell'
import { ApiError, getMapGroups, type ReportGroup } from '../services/api'

// Centre de Montréal, utilisé à l'ouverture de la carte
const montrealCenter: [number, number] = [45.5019, -73.5674]

// Date courte, par exemple « 15 déc. 2026 »
const dateFormat = new Intl.DateTimeFormat('fr-CA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

// Dessine le point d'un groupe : un rond coloré, plus grand quand il y a plus de personnes,
// avec le nombre de personnes au centre s'il y en a plus d'une
function groupIcon(group: ReportGroup, isSelected: boolean) {
  const size = 22 + Math.min(group.peopleCount - 1, 8) * 3 + (isSelected ? 6 : 0)
  const color = stressColors[Math.round(group.averageStress)]
  const border = isSelected ? '3px solid #0E1B3C' : '2px solid #FFFFFF'
  const label = group.peopleCount > 1 ? group.peopleCount : ''

  return L.divIcon({
    className: 'group-marker',
    iconSize: [size, size],
    html: `<div style="width:${size}px;height:${size}px;background:${color};border:${border}">${label}</div>`,
  })
}

export function CartePage() {
  const [groups, setGroups] = useState<ReportGroup[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const { filters } = useFilters()

  // Recharge les points à chaque changement de filtre
  useEffect(() => {
    setErrorMessage('')
    getMapGroups(filters)
      .then((response) => setGroups(response.groups))
      .catch((error) =>
        setErrorMessage(error instanceof ApiError ? error.message : 'Erreur inattendue.'),
      )
  }, [filters])

  const selected = groups.find((group) => group.id === selectedId) ?? null

  return (
    <>
      <PageHeader
        title="Carte des signalements"
        subtitle="Chaque point regroupe les signalements du même problème à moins de 25 m. Sa couleur montre le stress moyen."
      >
        <FilterBar />
      </PageHeader>

      <div className="map-layout">
        <section className="card map-card">
          <MapContainer center={montrealCenter} zoom={12} className="map">
            {/* Fond de carte OpenStreetMap, avec la mention obligatoire de la source */}
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {groups.map((group) => (
              <Marker
                key={group.id}
                position={[group.latitude, group.longitude]}
                icon={groupIcon(group, group.id === selectedId)}
                zIndexOffset={group.id === selectedId ? 1000 : group.peopleCount}
                eventHandlers={{ click: () => setSelectedId(group.id) }}
              />
            ))}
          </MapContainer>

          {/* Légende des couleurs, en bas à gauche de la carte */}
          <div className="map-legend">
            <span className="map-legend-title">Stress moyen</span>
            {[1, 2, 3, 4, 5].map((level) => (
              <span key={level} className="map-legend-item" title={stressNames[level]}>
                <span className="stress-dot" style={{ background: stressColors[level] }} />
                {level}
              </span>
            ))}
          </div>

          {errorMessage && <div className="map-error">{errorMessage}</div>}
        </section>

        {/* Panneau de droite : détail du groupe choisi */}
        <aside className="card map-panel">
          {selected ? (
            <>
              <p className="card-hint">Lieu sélectionné</p>
              <h2 className="map-panel-title">{selected.categoryName}</h2>
              <p className="card-hint">#{selected.reference}</p>

              <dl className="details">
                <dt>Lieu</dt>
                <dd>{selected.place ?? '—'}</dd>
                <dt>Zone</dt>
                <dd>{selected.zoneName ?? '—'}</dd>
                <dt>Personnes</dt>
                <dd>{selected.peopleCount}</dd>
                {selected.problemCount > 1 && (
                  <>
                    <dt>Regroupe</dt>
                    <dd>{selected.problemCount} signalements proches, avec leurs « moi aussi »</dd>
                  </>
                )}
                <dt>Stress</dt>
                <dd>
                  <AverageStressCell average={selected.averageStress} count={selected.reportCount} />
                </dd>
                <dt>Statut</dt>
                <dd>
                  <StatusPill status={selected.status} />
                </dd>
              </dl>

              {/* Chaque signalement du groupe, avec son propre stress */}
              <h3 className="members-title">
                {selected.reportCount > 1 ? `Les ${selected.reportCount} signalements` : 'Le signalement'}
              </h3>
              <ul className="members">
                {selected.members.map((member) => (
                  <li key={member.id}>
                    <div>
                      <span className="member-date">{dateFormat.format(new Date(member.createdAt))}</span>
                      {member.isJoined && <span className="joined">Moi aussi</span>}
                    </div>
                    <StressCell level={member.stressLevel} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="map-panel-empty">
              Cliquez sur un point de la carte pour voir le lieu.
              <span>{groups.length} lieux affichés</span>
            </div>
          )}
        </aside>
      </div>
    </>
  )
}
