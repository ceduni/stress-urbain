// Carte blanche qui entoure un graphe : un titre, une explication et le graphe.
// Si le graphe n'a pas encore de données, on affiche un message à la place.

import type { ReactNode } from 'react'

type Props = {
  title: string
  hint: string
  isEmpty?: boolean
  height?: number
  children: ReactNode
}

export function ChartCard({ title, hint, isEmpty = false, height = 260, children }: Props) {
  return (
    <section className="card">
      <h3>{title}</h3>
      <p className="card-hint">{hint}</p>
      <div className="chart" style={{ height }}>
        {isEmpty ? <div className="chart-empty">Pas encore de données.</div> : children}
      </div>
    </section>
  )
}
