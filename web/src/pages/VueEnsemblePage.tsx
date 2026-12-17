// Vue d'ensemble : les 4 chiffres clés, puis les graphes.
// Tous les calculs sont faits par le serveur, la page ne fait qu'afficher.

import { useEffect, useState } from 'react'

import { AverageStressChart } from '../components/charts/AverageStressChart'
import { ChartCard } from '../components/charts/ChartCard'
import { StressLevelsChart } from '../components/charts/StressLevelsChart'
import { WeeklyChart } from '../components/charts/WeeklyChart'
import { FilterBar } from '../components/FilterBar'
import { useFilters } from '../components/FiltersContext'
import { KpiCard } from '../components/KpiCard'
import { PageHeader } from '../components/PageHeader'
import { ApiError, getCharts, getSummary, type ChartsData, type Summary } from '../services/api'

// Écrit un nombre à la française (3,4 au lieu de 3.4)
const numberFormat = new Intl.NumberFormat('fr-CA', { maximumFractionDigits: 1 })

export function VueEnsemblePage() {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [charts, setCharts] = useState<ChartsData | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const { filters } = useFilters()

  // Recharge les chiffres et les graphes à chaque changement de filtre
  useEffect(() => {
    setErrorMessage('')
    Promise.all([getSummary(filters), getCharts(filters)])
      .then(([summaryResponse, chartsResponse]) => {
        setSummary(summaryResponse)
        setCharts(chartsResponse)
      })
      .catch((error) =>
        setErrorMessage(error instanceof ApiError ? error.message : 'Erreur inattendue.'),
      )
  }, [filters])

  const hasReports = (summary?.reportCount ?? 0) > 0
  // Hauteur des graphes horizontaux : environ 38 px par barre
  const barsHeight = (count: number) => Math.max(160, count * 38 + 30)

  // En attendant la réponse du serveur, on affiche un tiret
  const show = (value: number | null | undefined) =>
    value === null || value === undefined ? '—' : numberFormat.format(value)

  return (
    <>
      <PageHeader title="Vue d’ensemble" subtitle="Ce que vivent les citoyens dans leur quartier">
        <FilterBar />
      </PageHeader>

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

      {charts && (
        <>
          <div className="charts-row wide">
            <ChartCard
              title="Signalements par semaine"
              hint="12 dernières semaines, la semaine en cours en orange"
              isEmpty={!hasReports}
            >
              <WeeklyChart weeks={charts.weekly} />
            </ChartCard>
            <ChartCard
              title="Répartition des niveaux de stress"
              hint="Nombre de signalements pour chaque niveau, de 1 à 5"
              isEmpty={!hasReports}
            >
              <StressLevelsChart levels={charts.stressLevels} />
            </ChartCard>
          </div>

          <div className="charts-row">
            <ChartCard
              title="Stress moyen par type de problème"
              hint="Du plus stressant au moins stressant"
              isEmpty={charts.byCategory.length === 0}
              height={barsHeight(charts.byCategory.length)}
            >
              <AverageStressChart groups={charts.byCategory} />
            </ChartCard>
            <ChartCard
              title="Stress moyen par type de lieu"
              hint="Zone détectée autour du signalement"
              isEmpty={charts.byZone.length === 0}
              height={barsHeight(charts.byZone.length)}
            >
              <AverageStressChart groups={charts.byZone} />
            </ChartCard>
          </div>
        </>
      )}
    </>
  )
}
