// Visage dessiné pour chaque niveau de stress, de 1 (calme) à 5 (très stressé).
// Un rond plein qui passe du vert au rouge, avec une bouche qui se courbe de plus
// en plus vers le bas. Au niveau 5, la bouche s'ouvre et les sourcils se froncent.

import Svg, { Circle, Path } from 'react-native-svg'

type Props = {
  level: number
  size?: number
}

// Couleur du rond et couleur plus foncée des traits, pour chaque niveau
const faceColors: Record<number, { fill: string; line: string }> = {
  1: { fill: '#9ACD6A', line: '#4F7F2A' },
  2: { fill: '#F6D55C', line: '#9A7A12' },
  3: { fill: '#F7B26A', line: '#A0591A' },
  4: { fill: '#F2875C', line: '#9C3D17' },
  5: { fill: '#E8544B', line: '#8E1F1A' },
}

// Couleur à utiliser ailleurs (bordure de la case choisie, chiffre)
export const stressColors: Record<number, string> = {
  1: faceColors[1]!.line,
  2: faceColors[2]!.line,
  3: faceColors[3]!.line,
  4: faceColors[4]!.line,
  5: faceColors[5]!.line,
}

// Bouche de chaque niveau. Le niveau 5 a une bouche ouverte, remplie.
const mouths: Record<number, string> = {
  1: 'M8 13.8c1 1.7 2.4 2.6 4 2.6s3-.9 4-2.6',
  2: 'M8.8 14.6c1 .6 2 .9 3.2.9s2.2-.3 3.2-.9',
  3: 'M8.8 15.2h6.4',
  4: 'M8.8 16.4c.9-1 2-1.5 3.2-1.5s2.3.5 3.2 1.5',
  5: 'M8.6 17.2c0-2 1.5-3.2 3.4-3.2s3.4 1.2 3.4 3.2z',
}

export function StressFace({ level, size = 28 }: Props) {
  const colors = faceColors[level] ?? faceColors[3]!
  const isWorst = level === 5

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10.5} fill={colors.fill} stroke={colors.line} strokeWidth={0.8} />
      <Circle cx={9} cy={10} r={1.15} fill={colors.line} />
      <Circle cx={15} cy={10} r={1.15} fill={colors.line} />
      <Path
        d={mouths[level] ?? mouths[3]!}
        stroke={colors.line}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill={isWorst ? colors.line : 'none'}
      />
      {isWorst && (
        <>
          <Path d="M7.2 7.2l3 1.2" stroke={colors.line} strokeWidth={1.5} strokeLinecap="round" />
          <Path d="M16.8 7.2l-3 1.2" stroke={colors.line} strokeWidth={1.5} strokeLinecap="round" />
        </>
      )}
    </Svg>
  )
}
