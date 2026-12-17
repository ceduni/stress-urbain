// Niveau de stress affiché dans le tableau : une pastille de couleur,
// le chiffre et son nom, avec les mêmes couleurs que l'échelle de l'app

export const stressNames: Record<number, string> = {
  1: 'Un peu gêné',
  2: 'Gêné',
  3: 'Stressé',
  4: 'Très stressé',
  5: 'Extrêmement stressé',
}

export const stressColors: Record<number, string> = {
  1: '#FCEBA8',
  2: '#F8CF52',
  3: '#F7A25A',
  4: '#EF7446',
  5: '#E2453E',
}

export function StressCell({ level }: { level: number }) {
  return (
    <span className="stress-cell">
      <span className="stress-dot" style={{ background: stressColors[level] }} />
      {level} · {stressNames[level]}
    </span>
  )
}
