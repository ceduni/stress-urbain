// Graphe en barres horizontales : stress moyen par groupe (type de problème ou type de lieu).
// La couleur de chaque barre suit le niveau de stress le plus proche de la moyenne.

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

import type { AverageByGroup } from '../../services/api'
import { stressColors } from '../StressCell'
import { axisTick, chartColors, formatNumber } from './chartTheme'

type Props = {
  groups: AverageByGroup[]
}

export function AverageStressChart({ groups }: Props) {
  return (
    <ResponsiveContainer>
      <BarChart data={groups} layout="vertical" margin={{ top: 0, right: 40, left: 10, bottom: 0 }}>
        <XAxis type="number" domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={axisTick} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" width={150} tick={axisTick} axisLine={false} tickLine={false} />
        <Tooltip
          cursor={{ fill: chartColors.grid }}
          formatter={(value, _name, item) => [
            `${formatNumber(Number(value))} / 5 (${item.payload.reportCount} signalements)`,
            'Stress moyen',
          ]}
        />
        <Bar dataKey="averageStress" radius={[0, 6, 6, 0]} maxBarSize={22}>
          {groups.map((group) => (
            <Cell key={group.name} fill={stressColors[Math.round(group.averageStress)]} />
          ))}
          <LabelList
            dataKey="averageStress"
            position="right"
            formatter={(value) => formatNumber(Number(value))}
            style={{ fontSize: 12, fontWeight: 700, fill: chartColors.navy }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}
