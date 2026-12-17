// Statut d'un signalement, dans une petite pastille de couleur

import type { ReportStatus } from '../services/api'

const statusLabels: Record<ReportStatus, string> = {
  new: 'Nouveau',
  in_progress: 'En cours',
  resolved: 'Résolu',
  rejected: 'Refusé',
}

export function StatusPill({ status }: { status: ReportStatus }) {
  return <span className={`status-pill ${status}`}>{statusLabels[status]}</span>
}
