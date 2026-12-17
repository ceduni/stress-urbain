// Carte d'un chiffre clé : un titre, le chiffre en grand et une petite explication

type Props = {
  label: string
  value: string
  unit?: string
  hint: string
}

export function KpiCard({ label, value, unit, hint }: Props) {
  return (
    <section className="card kpi">
      <p className="kpi-label">{label}</p>
      <p className="kpi-value">
        {value}
        {unit && <span className="kpi-unit"> {unit}</span>}
      </p>
      <p className="card-hint">{hint}</p>
    </section>
  )
}
