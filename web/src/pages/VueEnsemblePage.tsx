// Vue d'ensemble : les 4 chiffres clés, calculés par le serveur sur tous les signalements.
// Les graphes seront ajoutés en dessous plus tard.

import { useEffect, useState } from 'react'

import { KpiCard } from '../components/KpiCard'
import { PageHeader } from '../components/PageHeader'
import { ApiError, getSummary, type Summary } from '../services/api'

// Écrit un nombre à la française (3,4 au lieu de 3.4)
const numberFormat = new Intl.NumberFormat('fr-CA', { maximumFractionDigits: 1 })

export function VueEnsemblePage() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    getSummary()
      .then(setSummary)
      .catch((error) =>
        setErrorMessage(error instanceof ApiError ? error.message : 'Erreur inattendue.'),
      )
  }, [])

  // En attendant la réponse du serveur, on affiche un tiret
  const show = (value: number | null | undefined) =>
    value === null || value === undefined ? '—' : numberFormat.format(value)

  return (
    <>
      <PageHeader title="Vue d’ensemble" subtitle="Ce que vivent les citoyens dans leur quartier" />

      {errorMessage && <p className="page-error">{errorMessage}</p>}

      <div className="kpi-grid">
        <KpiCard
          label="Signalements"
          value={show(summary?.reportCount)}
          hint="Nombre total, en comptant les « moi aussi »"
        />
        <KpiCard
          label="Citoyens différents"
          value={show(summary?.citizenCount)}
          hint="Personnes qui ont signalé au moins une fois"
        />
        <KpiCard
          label="Stress moyen"
          value={show(summary?.averageStress)}
          unit="/ 5"
          hint="Moyenne des niveaux choisis, de 1 à 5"
        />
        <KpiCard
          label="Très ou extrêmement stressés"
          value={show(summary?.highStressPercent)}
          unit="%"
          hint="Part des signalements aux niveaux 4 et 5"
        />
      </div>
    </>
  )
}
