// Signalements : la liste de tous les signalements, sous forme de tableau,
// 20 par page. Les données viennent du serveur, sans calcul.

import { useEffect, useState } from 'react'

import { PageHeader } from '../components/PageHeader'
import { StressCell } from '../components/StressCell'
import { StatusPill } from '../components/StatusPill'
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

  // Recharge la liste à chaque changement de page
  useEffect(() => {
    let isCancelled = false
    setIsLoading(true)
    setErrorMessage('')

    getReports(page, pageSize)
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
  }, [page])

  const total = data?.total ?? 0
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  const firstShown = total === 0 ? 0 : (page - 1) * pageSize + 1
  const lastShown = Math.min(page * pageSize, total)

  return (
    <>
      <PageHeader
        title="Signalements"
        subtitle={
          data ? `${total} signalements, du plus récent au plus ancien` : 'Du plus récent au plus ancien'
        }
      />

      <section className="card table-card">
        {errorMessage ? (
          <div className="table-message error">{errorMessage}</div>
        ) : isLoading && !data ? (
          <div className="table-message">Chargement des signalements…</div>
        ) : total === 0 ? (
          <div className="table-message">Aucun signalement pour le moment.</div>
        ) : (
          <table className={isLoading ? 'loading' : undefined}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Référence</th>
                <th>Problème</th>
                <th>Zone</th>
                <th>Lieu</th>
                <th>Stress</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {data?.reports.map((report) => (
                <tr key={report.id}>
                  <td>{dateFormat.format(new Date(report.createdAt))}</td>
                  <td className="strong">
                    #{report.reference}
                    {report.isJoined && <span className="joined">Moi aussi</span>}
                  </td>
                  <td>{report.categoryName}</td>
                  <td>{report.zoneName ?? '—'}</td>
                  <td>{report.place ?? '—'}</td>
                  <td>
                    <StressCell level={report.stressLevel} />
                  </td>
                  <td>
                    <StatusPill status={report.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {total > 0 && (
        <div className="pagination">
          <span>
            {firstShown} à {lastShown} sur {total}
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
