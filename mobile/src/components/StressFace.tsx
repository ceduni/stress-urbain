// Visage dessiné pour chaque niveau de stress, de 1 (un peu gêné) à 5 (extrêmement stressé).
// Un rond plein qui passe du jaune pâle au rouge (pas de vert, pour ne pas faire penser à content). Aucun visage n'est franchement content,
// puisque la personne signale un problème. Plus le niveau monte, plus le visage se crispe :
//   1 petit sourire gêné, 2 bouche droite, 3 bouche vers le bas
//   et sourcils inquiets, 4 dents serrées et goutte de sueur, 5 yeux plissés,
//   bouche grande ouverte et deux gouttes.

import Svg, { Circle, Path, Rect } from 'react-native-svg'

type Props = {
  level: number
  size?: number
}

// Couleur du rond et couleur plus foncée des traits, pour chaque niveau
const faceColors: Record<number, { fill: string; line: string }> = {
  1: { fill: '#FCEBA8', line: '#8F7420' },
  2: { fill: '#F8CF52', line: '#8E6A0E' },
  3: { fill: '#F7A25A', line: '#9A4F14' },
  4: { fill: '#EF7446', line: '#962F12' },
  5: { fill: '#E2453E', line: '#861A16' },
}

// Couleur à utiliser ailleurs (bordure de la case choisie, chiffre)
export const stressColors: Record<number, string> = {
  1: faceColors[1]!.line,
  2: faceColors[2]!.line,
  3: faceColors[3]!.line,
  4: faceColors[4]!.line,
  5: faceColors[5]!.line,
}

const sweat = '#8FD0F7'
const sweatLine = '#3B8CC4'

export function StressFace({ level, size = 28 }: Props) {
  const colors = faceColors[level] ?? faceColors[3]!
  const stroke = {
    stroke: colors.line,
    strokeWidth: 1.5,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  }

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10.5} fill={colors.fill} stroke={colors.line} strokeWidth={0.8} />

      {/* Yeux. Au niveau 5, ils sont plissés très fort */}
      {level === 5 ? (
        <>
          <Path d="M7.4 9.2l2.4 1.2-2.4 1.2" {...stroke} />
          <Path d="M16.6 9.2l-2.4 1.2 2.4 1.2" {...stroke} />
        </>
      ) : (
        <>
          <Circle cx={9} cy={10.2} r={1.15} fill={colors.line} />
          <Circle cx={15} cy={10.2} r={1.15} fill={colors.line} />
        </>
      )}

      {/* Sourcils */}
      {(level === 3 || level === 4) && (
        <>
          <Path d="M7.2 8l2.6-1.2" {...stroke} />
          <Path d="M16.8 8l-2.6-1.2" {...stroke} />
        </>
      )}
      {level === 5 && (
        <>
          <Path d="M7 6.6l2.8 1" {...stroke} />
          <Path d="M17 6.6l-2.8 1" {...stroke} />
        </>
      )}

      {/* Bouche */}
      {level === 1 && <Path d="M8.8 14.6c1 .6 2 .9 3.2.9s2.2-.3 3.2-.9" {...stroke} />}
      {level === 2 && <Path d="M8.8 15.2h6.4" {...stroke} />}
      {level === 3 && <Path d="M8.8 16.4c.9-1 2-1.5 3.2-1.5s2.3.5 3.2 1.5" {...stroke} />}
      {level === 4 && (
        <>
          <Rect x={8.2} y={14} width={7.6} height={3.4} rx={1.3} fill="#FFFFFF" stroke={colors.line} strokeWidth={1.2} />
          <Path d="M8.6 15.7h6.8M10.7 14.2v3M13.3 14.2v3" stroke={colors.line} strokeWidth={0.8} />
        </>
      )}
      {level === 5 && (
        <Path d="M8.4 18c0-2.6 1.6-4.2 3.6-4.2s3.6 1.6 3.6 4.2z" fill={colors.line} stroke={colors.line} strokeWidth={1.2} strokeLinejoin="round" />
      )}

      {/* Gouttes de sueur */}
      {level >= 4 && <Drop x={19.4} y={7.2} />}
      {level === 5 && <Drop x={4.6} y={8.4} />}
    </Svg>
  )
}

// Petite goutte de sueur, pointe vers le haut
function Drop({ x, y }: { x: number; y: number }) {
  return (
    <Path
      d={`M${x} ${y - 2.6}c1.3 1.6 1.9 2.6 1.9 3.4a1.9 1.9 0 0 1-3.8 0c0-.8.6-1.8 1.9-3.4z`}
      fill={sweat}
      stroke={sweatLine}
      strokeWidth={0.6}
    />
  )
}
