// Réglages communs à tous les graphes, pour qu'ils aient le même style que le site

export const chartColors = {
  navy: '#0E1B3C',
  orange: '#FFAD14',
  grid: '#F0EBE0',
  text: '#6B7186',
}

// Style du texte des axes
export const axisTick = { fontSize: 12, fill: chartColors.text }

// Nombre à la française, avec une décimale au plus (3,4)
export const formatNumber = (value: number) =>
  value.toLocaleString('fr-CA', { maximumFractionDigits: 1 })
