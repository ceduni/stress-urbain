// Priorités : les lieux avec un problème encore ouvert, classés par score de priorité (sur 25).
// Un lieu réunit les signalements du même problème à moins de 25 m, « moi aussi » compris.
// Le score est calculé par le serveur (voir server/src/routes/urbaniste.ts).
// La page montre le score, sa classe et le détail des 5 facteurs.

import { Fragment, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'

import { FilterBar } from '../components/FilterBar'
import { useFilters } from '../components/FiltersContext'
import { PageHeader } from '../components/PageHeader'
import { ApiError, getPriorities, type Priority, type PriorityLevel } from '../services/api'

const levelLabels: Record<PriorityLevel, string> = {
  critical: 'Critique',
  serious: 'Sérieux',
  moderate: 'Modéré',
  low: 'Faible',
}

// Les 5 facteurs du score, avec leur explication
const factors: { key: keyof Priority['factors']; label: string; explanation: string }[] = [
  { key: 'frequency', label: 'Fréquence', explanation: 'Nombre de personnes qui ont signalé ce problème' },
  { key: 'intensity', label: 'Intensité', explanation: 'Stress moyen des personnes, de 1 à 5' },
  { key: 'persistence', label: 'Persistance', explanation: 'Temps entre le premier et le dernier signalement' },
  { key: 'vulnerability', label: 'Vulnérabilité', explanation: 'Type de lieu : école et garderie comptent le plus' },
  { key: 'proximity', label: 'Proximité', explanation: 'Distance à une école, garderie, hôpital ou résidence pour aînés' },
]

const dateFormat = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', year: 'numeric' })
const formatNumber = (value: number) => value.toLocaleString('fr-CA', { maximumFractionDigits: 1 })

export function PrioritesPage() {
  const [priorities, setPriorities] = useState<Priority[] | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const { filters } = useFilters()

  // Recalcule les priorités à chaque changement de filtre
  useEffect(() => {
    setErrorMessage('')
    setPriorities(null)
    getPriorities(filters)
      .then((response) => setPriorities(response.priorities))
      .catch((error) =>
        setErrorMessage(error instanceof ApiError ? error.message : 'Erreur inattendue.'),
      )
  }, [filters])

  return (
    <>
      <PageHeader
        title="Lieux à traiter en priorité"
        subtitle="Score = fréquence + intensité + persistance + vulnérabilité + proximité d’un lieu sensible"
      >
        <FilterBar hideStatus />
      </PageHeader>

      {/* Rappel des classes de priorité */}
      <div className="level-legend">
        <span className="level-pill critical">Critique · 20 à 25</span>
        <span className="level-pill serious">Sérieux · 15 à 19</span>
        <span className="level-pill moderate">Modéré · 10 à 14</span>
        <span className="level-pill low">Faible · 5 à 9</span>
        <span className="level-legend-note">Chaque facteur est noté de 1 à 5. Seuls les problèmes encore ouverts sont classés.</span>
      </div>

      <section className="card table-card">
        {errorMessage ? (
          <div className="table-message error">{errorMessage}</div>
        ) : !priorities ? (
          <div className="table-message">Calcul des priorités…</div>
        ) : priorities.length === 0 ? (
          <div className="table-message">Aucun problème ouvert avec ces filtres.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Rang</th>
                <th>Problème</th>
                <th>Lieu</th>
                <th>Personnes</th>
                {factors.map((factor) => (
                  <th key={factor.key} title={factor.explanation} className="factor-head">
                    {factor.label}
                  </th>
                ))}
                <th>Score</th>
                <th aria-label="Détail" />
              </tr>
            </thead>
            <tbody>
              {priorities.map((priority, index) => {
                const isOpen = openId === priority.id

                return (
                  <Fragment key={priority.id}>
                    <tr className={isOpen ? 'group-open' : undefined}>
                      <td>
                        <span className="rank">{index + 1}</span>
                      </td>
                      <td>
                        <div className="strong">{priority.categoryName}</div>
                        <div className="card-hint">#{priority.reference}</div>
                      </td>
                      <td>
                        <div>{priority.place ?? '—'}</div>
                        <div className="card-hint">{priority.zoneName ?? '—'}</div>
                      </td>
                      <td>
                        <span className={priority.peopleCount > 1 ? 'people-count many' : 'people-count'}>
                          {priority.peopleCount}
                        </span>
                      </td>
                      {factors.map((factor) => (
                        <td key={factor.key}>
                          <span className="factor" title={factor.explanation}>
                            {formatNumber(priority.factors[factor.key])}
                          </span>
                        </td>
                      ))}
                      <td>
                        <div className="score">
                          <span className="score-value">{formatNumber(priority.score)}</span>
                          <span className="score-max">/ 25</span>
                          <span className={`level-pill ${priority.level}`}>{levelLabels[priority.level]}</span>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={isOpen ? 'expand-button open' : 'expand-button'}
                          aria-expanded={isOpen}
                          aria-label={isOpen ? 'Masquer le détail' : 'Voir le détail du score'}
                          onClick={() => setOpenId(isOpen ? null : priority.id)}
                        >
                          <ChevronDown size={18} />
                        </button>
                      </td>
                    </tr>

                    {/* Détail du score, en phrases */}
                    {isOpen && (
                      <tr className="member-row">
                        <td />
                        <td colSpan={11}>
                          <ul className="score-details">
                            <li>
                              <b>Fréquence {priority.factors.frequency}</b> : {priority.peopleCount}{' '}
                              {priority.peopleCount > 1 ? 'personnes ont signalé' : 'personne a signalé'} ce problème
                              {priority.problemCount > 1
                                ? ` à cet endroit (${priority.problemCount} signalements proches et leurs « moi aussi »).`
                                : '.'}
                            </li>
                            <li>
                              <b>Intensité {formatNumber(priority.factors.intensity)}</b> : stress moyen de{' '}
                              {formatNumber(priority.factors.intensity)} sur 5.
                            </li>
                            <li>
                              <b>Persistance {priority.factors.persistence}</b> : signalé du{' '}
                              {dateFormat.format(new Date(priority.firstReportedAt))} au{' '}
                              {dateFormat.format(new Date(priority.lastReportedAt))}.
                            </li>
                            <li>
                              <b>Vulnérabilité {priority.factors.vulnerability}</b> : lieu de type{' '}
                              {priority.zoneName ?? 'inconnu'}
                              {priority.problemCount > 1 ? ' (la zone la plus vulnérable du lieu).' : '.'}
                            </li>
                            <li>
                              <b>Proximité {priority.factors.proximity}</b> :{' '}
                              {priority.sensitiveDistanceM === null
                                ? 'aucun lieu sensible à moins de 500 m.'
                                : priority.sensitiveDistanceM === 0
                                  ? 'le signalement est sur un lieu sensible.'
                                  : `lieu sensible le plus proche à ${priority.sensitiveDistanceM} m.`}
                            </li>
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}
