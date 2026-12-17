// Signalements : un tableau avec une ligne par groupe (signalement d'origine et ses « moi aussi »),
// 20 groupes par page. La flèche d'une ligne affiche chaque personne du groupe
// avec son propre niveau de stress.

import { Fragment, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'

import { FilterBar } from '../components/FilterBar'
import { useFilters } from '../components/FiltersContext'
import { PageHeader } from '../components/PageHeader'
import { StatusPill } from '../components/StatusPill'
import { AverageStressCell, StressCell } from '../components/StressCell'
import { ApiError, getReports, type ReportListResponse } from '../services/api'

const pageSize = 20

// Date courte, par exemple « 15 déc. 2026 »
const dateFormat = new Intl.DateTimeFormat('fr-CA', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})

export function SignalementsPage() {
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ReportListResponse | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  // Groupes dont le détail est ouvert
  const [openIds, setOpenIds] = useState<string[]>([])
  const { filters } = useFilters()

  // Quand un filtre change, on revient à la première page
  useEffect(() => {
    setPage(1)
  }, [filters])

  // Recharge la liste à chaque changement de page ou de filtre
  useEffect(() => {
    let isCancelled = false
    setIsLoading(true)
    setErrorMessage('')

    getReports(page, pageSize, filters)
      .then((response) => {
        if (!isCancelled) setData(response)
      })
      .catch((error) => {
        if (!isCancelled) {
          setErrorMessage(error instanceof ApiError ? error.message : 'Erreur inattendue.')
        }
      })
      .finally(() => {
        if (!isCancelled) setIsLoading(false)
      })

    return () => {
      isCancelled = true
    }
  }, [page, filters])

  function toggle(id: string) {
    setOpenIds((ids) => (ids.includes(id) ? ids.filter((openId) => openId !== id) : [...ids, id]))
  }

  const total = data?.total ?? 0
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const firstShown = total === 0 ? 0 : (page - 1) * pageSize + 1
  const lastShown = Math.min(page * pageSize, total)

  return (
    <>
      <PageHeader
        title="Signalements"
        subtitle={
          data
            ? `${data.reportTotal} signalements regroupés en ${total} problèmes, du plus récent au plus ancien`
            : 'Du plus récent au plus ancien'
        }
      >
        <FilterBar />
      </PageHeader>

      <section className="card table-card">
        {errorMessage ? (
          <div className="table-message error">{errorMessage}</div>
        ) : isLoading && !data ? (
          <div className="table-message">Chargement des signalements…</div>
        ) : total === 0 ? (
          <div className="table-message">Aucun signalement avec ces filtres.</div>
        ) : (
          <table className={isLoading ? 'loading' : undefined}>
            <thead>
              <tr>
                <th>Dernier signalement</th>
                <th>Référence</th>
                <th>Problème</th>
                <th>Zone</th>
                <th>Lieu</th>
                <th>Personnes</th>
                <th>Stress</th>
                <th>Statut</th>
                <th aria-label="Détail" />
              </tr>
            </thead>
            <tbody>
              {data?.groups.map((group) => {
                const isOpen = openIds.includes(group.id)
                const hasMembers = group.reportCount > 1

                return (
                  <Fragment key={group.id}>
                    <tr className={isOpen ? 'group-open' : undefined}>
                      <td>{dateFormat.format(new Date(group.lastReportedAt))}</td>
                      <td className="strong">#{group.reference}</td>
                      <td>{group.categoryName}</td>
                      <td>{group.zoneName ?? '—'}</td>
                      <td>{group.place ?? '—'}</td>
                      <td>
                        <span className={hasMembers ? 'people-count many' : 'people-count'}>
                          {group.peopleCount}
                        </span>
                      </td>
                      <td>
                        <AverageStressCell average={group.averageStress} count={group.reportCount} />
                      </td>
                      <td>
                        <StatusPill status={group.status} />
                      </td>
                      <td>
                        {hasMembers && (
                          <button
                            type="button"
                            className={isOpen ? 'expand-button open' : 'expand-button'}
                            aria-expanded={isOpen}
                            aria-label={isOpen ? 'Masquer les personnes' : 'Voir chaque personne'}
                            onClick={() => toggle(group.id)}
                          >
                            <ChevronDown size={18} />
                          </button>
                        )}
                      </td>
                    </tr>

                    {/* Détail : chaque signalement du groupe avec son propre stress */}
                    {isOpen &&
                      group.members.map((member) => (
                        <tr key={member.id} className="member-row">
                          <td>{dateFormat.format(new Date(member.createdAt))}</td>
                          <td>#{member.reference}</td>
                          <td colSpan={4}>
                            {member.isJoined ? (
                              <span className="joined">Moi aussi</span>
                            ) : (
                              <span className="origin">Signalement d’origine</span>
                            )}
                          </td>
                          <td colSpan={3}>
                            <StressCell level={member.stressLevel} />
                          </td>
                        </tr>
                      ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </section>

      {total > 0 && (
        <div className="pagination">
          <span>
            {firstShown} à {lastShown} sur {total} problèmes
          </span>
          <div className="pagination-buttons">
            <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Précédent
            </button>
            <button
              type="button"
              className="primary"
              disabled={page >= lastPage}
              onClick={() => setPage(page + 1)}
            >
              Suivant
            </button>
          </div>
        </div>
      )}
    </>
  )
}
