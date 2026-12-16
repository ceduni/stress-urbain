// Carte blanche qui contiendra un chiffre, un graphe, la carte ou un tableau.
// Pour l'instant, elle n'affiche qu'un emplacement vide : aucune donnée n'est branchée.

import type { CSSProperties } from 'react'

type Props = {
  title: string
  hint?: string
  style?: CSSProperties
}

export function Card({ title, hint, style }: Props) {
  return (
    <section className="card" style={style}>
      <h3>{title}</h3>
      {hint && <p className="card-hint">{hint}</p>}
      <div className="placeholder">À venir</div>
    </section>
  )
}
