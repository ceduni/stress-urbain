// Graphe en barres : nombre de signalements par semaine, sur les 12 dernières semaines.
// La semaine en cours est en orange, les autres en bleu foncé.

import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { axisTick, chartColors } from './chartTheme'

type Props = {
  weeks: { weekStart: string; reportCount: number }[]
}

// Début de la semaine, par exemple « 14 déc. »
const weekFormat = new Intl.DateTimeFormat('fr-CA', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function WeeklyChart({ weeks }: Props) {
  const data = weeks.map((week) => ({
    label: weekFormat.format(new Date(week.weekStart)),
    count: week.reportCount,
  }))

  return (
    <ResponsiveContainer>
      <BarChart data={data} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={chartColors.grid} />
        <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} interval={1} />
        <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: chartColors.grid }}
          formatter={(value) => [value, 'Signalements']}
          labelFormatter={(label) => `Semaine du ${label}`}
        />
        <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={36}>
          {data.map((week, index) => (
            <Cell key={week.label} fill={index === data.length - 1 ? chartColors.orange : chartColors.navy} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
