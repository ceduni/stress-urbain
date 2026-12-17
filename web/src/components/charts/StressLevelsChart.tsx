// Graphe en barres : combien de signalements pour chaque niveau de stress, de 1 à 5.
// Chaque barre a la couleur de son niveau, comme l'échelle de l'app.

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import { stressColors, stressNames } from '../StressCell'
import { axisTick, chartColors } from './chartTheme'

type Props = {
  levels: { level: number; reportCount: number }[]
}

export function StressLevelsChart({ levels }: Props) {
  const data = levels.map((level) => ({
    label: String(level.level),
    name: stressNames[level.level],
    level: level.level,
    count: level.reportCount,
  }))

  return (
    <ResponsiveContainer>
      <BarChart data={data} margin={{ top: 20, right: 0, left: -20, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={chartColors.grid} />
        <XAxis dataKey="label" tick={axisTick} axisLine={false} tickLine={false} />
        <YAxis tick={axisTick} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          cursor={{ fill: chartColors.grid }}
          formatter={(value) => [value, 'Signalements']}
          labelFormatter={(_label, payload) => payload?.[0]?.payload?.name ?? ''}
        />
        <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
          {data.map((level) => (
            <Cell key={level.level} fill={stressColors[level.level]} />
          ))}
          <LabelList dataKey="count" position="top" style={{ fontSize: 12, fontWeight: 700, fill: chartColors.navy }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
