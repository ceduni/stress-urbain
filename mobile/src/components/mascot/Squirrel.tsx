// Noisette, l'écureuil qui accompagne le citoyen pendant le signalement.
// Dessiné en SVG, avec une humeur (content, curieux, gêné, mal à l'aise, inquiet,
// stressé, paniqué, calme, fête) qui change ses yeux, ses sourcils et sa bouche.
// Quand il est stressé ou paniqué, il transpire, sa queue se gonfle et il tremble,
// pour montrer qu'il ressent la même chose que la personne. Les animations sont faites
// avec Animated, l'outil d'animation de React Native.
//   la queue se balance doucement
//   le corps respire (plus lentement quand il est calme)
//   il cligne des yeux de temps en temps
//   il saute quand bounceKey change (par exemple quand on le touche)
//   il tremble et une goutte de sueur coule quand il est stressé ou paniqué

import { useEffect, useRef, useState } from 'react'
import { Animated, Easing, View } from 'react-native'
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg'

export type SquirrelMood =
  | 'happy'
  | 'curious'
  | 'awkward'
  | 'uneasy'
  | 'worried'
  | 'stressed'
  | 'panicked'
  | 'calm'
  | 'celebrate'

// Intensité du stress affiché, de 0 (aucun) à 3 (paniqué)
function stressOf(mood: SquirrelMood) {
  if (mood === 'panicked') return 3
  if (mood === 'stressed') return 2
  if (mood === 'worried') return 1
  return 0
}

type Props = {
  mood?: SquirrelMood
  size?: number
  // Change ce nombre pour le faire sauter une fois
  bounceKey?: number
}

// Le dessin occupe cette zone de l'image d'origine
const viewBox = '240 60 300 370'
const ratio = 370 / 300
const tailViewBox = '240 60 360 370'

const fur = '#D2722F'
const furDark = '#B95A22'
const furLight = '#E9945A'
const cream = '#F6E3C8'
const brown = '#5A2E1A'
const ink = '#2B1A12'
const sweat = '#8FD0F7'
const sweatLine = '#3B8CC4'

export function Squirrel({ mood = 'happy', size = 90, bounceKey = 0 }: Props) {
  const tail = useRef(new Animated.Value(0)).current
  const breath = useRef(new Animated.Value(0)).current
  const jump = useRef(new Animated.Value(0)).current
  const shake = useRef(new Animated.Value(0)).current
  const drip = useRef(new Animated.Value(0)).current
  const stress = stressOf(mood)
  const [isBlinking, setIsBlinking] = useState(false)

  // Queue qui se balance, vite quand il fait la fête ou qu'il panique,
  // lentement quand il est inquiet
  useEffect(() => {
    const duration =
      mood === 'celebrate' || mood === 'panicked'
        ? 450
        : mood === 'stressed'
          ? 700
          : mood === 'calm'
            ? 2200
            : mood === 'worried' || mood === 'uneasy'
              ? 2000
              : 1400
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(tail, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(tail, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [mood, tail])

  // Respiration, lente et ample quand il est calme pour inviter à respirer avec lui
  useEffect(() => {
    const duration = mood === 'calm' ? 2600 : stress >= 2 ? 700 : 1300
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, {
          toValue: 1,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breath, {
          toValue: 0,
          duration,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [mood, stress, breath])

  // Clignement des yeux toutes les 3 à 5 secondes
  useEffect(() => {
    let blinkTimer: ReturnType<typeof setTimeout>
    let openTimer: ReturnType<typeof setTimeout>

    function scheduleBlink() {
      blinkTimer = setTimeout(
        () => {
          setIsBlinking(true)
          openTimer = setTimeout(() => {
            setIsBlinking(false)
            scheduleBlink()
          }, 140)
        },
        3000 + Math.random() * 2000,
      )
    }

    scheduleBlink()
    return () => {
      clearTimeout(blinkTimer)
      clearTimeout(openTimer)
    }
  }, [])

  // Petit saut
  useEffect(() => {
    if (bounceKey === 0) {
      return
    }
    jump.setValue(0)
    Animated.sequence([
      Animated.timing(jump, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.spring(jump, { toValue: 0, friction: 4, useNativeDriver: true }),
    ]).start()
  }, [bounceKey, jump])

  // En fête, il saute en continu
  useEffect(() => {
    if (mood !== 'celebrate') {
      return
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(jump, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(jump, { toValue: 0, duration: 260, useNativeDriver: true }),
        Animated.delay(500),
      ]),
    )
    loop.start()
    return () => {
      loop.stop()
      jump.setValue(0)
    }
  }, [mood, jump])

  // Tremblement, plus rapide quand il panique
  useEffect(() => {
    if (stress < 2) {
      shake.setValue(0)
      return
    }
    const step = stress === 3 ? 45 : 70
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: step, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: step * 2, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: step, useNativeDriver: true }),
        Animated.delay(stress === 3 ? 120 : 600),
      ]),
    )
    loop.start()
    return () => {
      loop.stop()
      shake.setValue(0)
    }
  }, [stress, shake])

  // Goutte de sueur qui coule le long de la tête
  useEffect(() => {
    if (stress < 2) {
      return
    }
    drip.setValue(0)
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drip, {
          toValue: 1,
          duration: stress === 3 ? 800 : 1300,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(drip, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(stress === 3 ? 150 : 500),
      ]),
    )
    loop.start()
    return () => loop.stop()
  }, [stress, drip])

  const width = size
  const height = size * ratio

  const tailRotation = tail.interpolate({ inputRange: [0, 1], outputRange: ['-5deg', '6deg'] })
  const bodyScale = breath.interpolate({
    inputRange: [0, 1],
    outputRange: [1, mood === 'calm' ? 1.045 : 1.02],
  })
  const jumpOffset = jump.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.16] })
  const shakeOffset = shake.interpolate({
    inputRange: [-1, 1],
    outputRange: [-size * (stress === 3 ? 0.035 : 0.02), size * (stress === 3 ? 0.035 : 0.02)],
  })
  const dripOffset = drip.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.22] })
  const dripOpacity = drip.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] })

  return (
    <Animated.View
      style={{ width, height, transform: [{ translateY: jumpOffset }, { translateX: shakeOffset }] }}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Noisette, l’écureuil qui vous accompagne"
    >
      {/* Flaque de sueur quand il panique */}
      {stress === 3 && (
        <View
          style={{
            position: 'absolute',
            left: width * 0.08,
            right: width * 0.22,
            bottom: -height * 0.012,
            height: height * 0.045,
            borderRadius: 999,
            backgroundColor: 'rgba(143, 208, 247, 0.7)',
          }}
        />
      )}

      {/* Ombre au sol */}
      <View
        style={{
          position: 'absolute',
          left: width * 0.12,
          right: width * 0.18,
          bottom: 0,
          height: height * 0.05,
          borderRadius: 999,
          backgroundColor: 'rgba(0, 0, 0, 0.08)',
        }}
      />

      {/* Queue, derrière le corps, qui pivote depuis sa base */}
      <Animated.View
        style={{
          position: 'absolute',
          width,
          height,
          transformOrigin: '44% 90%',
          transform: [{ rotate: tailRotation }],
        }}
      >
        {/* Zone un peu plus large pour que la queue gonflée ne soit pas coupée */}
        <Svg width={width * 1.2} height={height} viewBox={tailViewBox}>
          <Tail puff={stress >= 2 ? stress - 1 : 0} />
        </Svg>
      </Animated.View>

      {/* Corps et tête, qui respirent */}
      <Animated.View
        style={{
          position: 'absolute',
          width,
          height,
          transformOrigin: '50% 100%',
          transform: [{ scale: bodyScale }],
        }}
      >
        <Svg width={width} height={height} viewBox={viewBox}>
          <Body earsBack={stress === 3} blush={mood === 'awkward'} />
          <Face mood={mood} isBlinking={isBlinking} />
          <Scarf />
          <Acorn />
          <Sweat stress={stress} />
        </Svg>
      </Animated.View>

      {/* Goutte qui coule, par-dessus le dessin */}
      {stress >= 2 && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width,
            height,
            opacity: dripOpacity,
            transform: [{ translateY: dripOffset }],
          }}
        >
          <Svg width={width} height={height} viewBox={viewBox}>
            <Drop x={408} y={176} scale={stress === 3 ? 1.3 : 1} />
          </Svg>
        </Animated.View>
      )}
    </Animated.View>
  )
}

// puff vaut 0 (normale), 1 (gonflée) ou 2 (très gonflée et hérissée)
function Tail({ puff = 0 }: { puff?: number }) {
  const extra = puff * 7
  const tufts = [
    [520, 236],
    [512, 196],
    [494, 160],
    [464, 134],
    [428, 126],
    [516, 280],
    [500, 322],
    [474, 356],
  ]

  return (
    <>
      {/* Poils hérissés autour de la queue */}
      {puff > 0 &&
        tufts.map(([cx, cy]) => {
          const angle = Math.atan2(cy - 250, cx - 440)
          const length = 18 + extra + 10
          return (
            <Path
              key={`spike-${cx}-${cy}`}
              d={`M${cx - Math.sin(angle) * 10} ${cy + Math.cos(angle) * 10} L${cx + Math.cos(angle) * length} ${cy + Math.sin(angle) * length} L${cx + Math.sin(angle) * 10} ${cy - Math.cos(angle) * 10} Z`}
              fill={furDark}
            />
          )
        })}
      <Path
        d="M372 392 C 470 392, 528 318, 520 236 C 514 168, 462 120, 410 132 C 368 142, 362 196, 400 214 C 430 228, 452 250, 446 290 C 440 330, 410 352, 372 356 Z"
        fill={furDark}
      />
      {[
        [520, 236, 18],
        [512, 196, 18],
        [494, 160, 18],
        [464, 134, 18],
        [428, 126, 17],
        [516, 280, 17],
        [500, 322, 17],
        [474, 356, 17],
      ].map(([cx, cy, r]) => (
        <Circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r + extra} fill={furDark} />
      ))}
      <Path
        d="M390 372 C 470 368, 506 306, 500 240 C 496 186, 460 150, 422 154 C 394 158, 392 190, 418 202 C 452 218, 474 252, 466 296 C 460 334, 428 356, 390 362 Z"
        fill={fur}
      />
      <Path
        d="M430 172 C 470 178, 488 220, 486 256"
        fill="none"
        stroke={furLight}
        strokeWidth={9}
        strokeLinecap="round"
      />
      <Path
        d="M470 300 C 462 330, 440 350, 410 358"
        fill="none"
        stroke={furLight}
        strokeWidth={7}
        strokeLinecap="round"
      />
    </>
  )
}

function Body({ earsBack = false, blush = false }: { earsBack?: boolean; blush?: boolean }) {
  // Quand il panique, les oreilles se rabattent vers l'arrière
  const leftEar = earsBack ? 'rotate(-28 312 142)' : undefined
  const rightEar = earsBack ? 'rotate(28 356 142)' : undefined

  return (
    <>
      {/* Pattes arrière */}
      <Ellipse cx={300} cy={404} rx={30} ry={13} fill={furDark} />
      <Ellipse cx={368} cy={404} rx={30} ry={13} fill={furDark} />

      {/* Corps et ventre */}
      <Path
        d="M334 248 C 398 248, 404 300, 400 336 C 396 380, 368 402, 334 402 C 300 402, 272 380, 268 336 C 264 300, 270 248, 334 248 Z"
        fill={fur}
      />
      <Path
        d="M334 274 C 370 274, 374 316, 372 344 C 370 374, 354 390, 334 390 C 314 390, 298 374, 296 344 C 294 316, 298 274, 334 274 Z"
        fill={cream}
      />

      {/* Oreilles */}
      <G transform={leftEar}>
        <Path
          d="M300 140 C 284 110, 288 84, 298 70 C 302 80, 308 72, 310 82 C 318 98, 322 124, 320 146 Z"
          fill={furDark}
        />
        <Path d="M304 136 C 296 116, 298 100, 303 92 C 310 106, 314 122, 314 138 Z" fill="#F2B8A0" />
      </G>
      <G transform={rightEar}>
        <Path
          d="M368 140 C 384 110, 380 84, 370 70 C 366 80, 360 72, 358 82 C 350 98, 346 124, 348 146 Z"
          fill={furDark}
        />
        <Path d="M364 136 C 372 116, 370 100, 365 92 C 358 106, 354 122, 354 138 Z" fill="#F2B8A0" />
      </G>

      {/* Tête, joues et museau */}
      <Path
        d="M334 124 C 392 124, 412 160, 410 196 C 408 240, 376 262, 334 262 C 292 262, 260 240, 258 196 C 256 160, 276 124, 334 124 Z"
        fill={fur}
      />
      <Path d="M262 206 C 248 212, 250 232, 268 232 Z" fill={fur} />
      <Path d="M406 206 C 420 212, 418 232, 400 232 Z" fill={fur} />
      <Path
        d="M334 194 C 366 194, 380 214, 378 230 C 376 248, 358 258, 334 258 C 310 258, 292 248, 290 230 C 288 214, 302 194, 334 194 Z"
        fill={cream}
      />
      <Path
        d="M322 132 C 326 124, 334 122, 338 130 C 342 122, 350 124, 348 134"
        fill="none"
        stroke={furDark}
        strokeWidth={4}
        strokeLinecap="round"
      />

      {/* Joues roses et nez. Gêné, il rougit davantage */}
      <Ellipse cx={282} cy={216} rx={blush ? 16 : 12} ry={blush ? 9 : 7} fill={blush ? '#EE6F5C' : '#F2A08A'} opacity={0.85} />
      <Ellipse cx={386} cy={216} rx={blush ? 16 : 12} ry={blush ? 9 : 7} fill={blush ? '#EE6F5C' : '#F2A08A'} opacity={0.85} />
      <Path
        d="M326 208 C 326 202, 342 202, 342 208 C 342 214, 334 218, 334 218 C 334 218, 326 214, 326 208 Z"
        fill={brown}
      />
    </>
  )
}

// Yeux, sourcils et bouche, selon l'humeur
function Face({ mood, isBlinking }: { mood: SquirrelMood; isBlinking: boolean }) {
  // Quand il panique, il ne cligne pas des yeux (il fixe, les yeux grands ouverts)
  const closedEyes = (isBlinking && mood !== 'panicked') || mood === 'calm'

  return (
    <>
      {/* Yeux */}
      {mood === 'celebrate' ? (
        // Yeux plissés de joie
        <>
          <Path d="M294 192 Q306 176 318 192" {...line(4.5)} />
          <Path d="M350 192 Q362 176 374 192" {...line(4.5)} />
        </>
      ) : closedEyes ? (
        // Yeux fermés, paisibles
        <>
          <Path d="M294 188 Q306 198 318 188" {...line(4)} />
          <Path d="M350 188 Q362 198 374 188" {...line(4)} />
        </>
      ) : mood === 'panicked' ? (
        <WideEyes />
      ) : (
        <>
          <Eyes
            lookAside={mood === 'curious' || mood === 'awkward'}
            small={mood === 'worried' || mood === 'stressed'}
          />
        </>
      )}

      {/* Sourcils, foncés et épais quand il est inquiet pour bien se voir */}
      {mood === 'worried' ? (
        // Inquiet, les sourcils remontent vers le milieu
        <>
          <Path d="M290 170 Q304 166 318 154" {...line(5.5, brown)} />
          <Path d="M350 154 Q364 166 378 170" {...line(5.5, brown)} />
        </>
      ) : mood === 'stressed' ? (
        // Stressé, encore plus relevés et rapprochés
        <>
          <Path d="M288 168 Q304 162 320 146" {...line(6, brown)} />
          <Path d="M348 146 Q364 162 380 168" {...line(6, brown)} />
        </>
      ) : mood === 'panicked' ? (
        // Paniqué, très hauts au-dessus des grands yeux
        <>
          <Path d="M286 160 Q302 150 320 138" {...line(6, brown)} />
          <Path d="M348 138 Q366 150 382 160" {...line(6, brown)} />
        </>
      ) : mood === 'uneasy' ? (
        // Mal à l'aise, sourcils à peine relevés au milieu
        <>
          <Path d="M292 166 Q304 164 317 160" {...line(4, brown)} />
          <Path d="M351 160 Q364 164 376 166" {...line(4, brown)} />
        </>
      ) : mood === 'awkward' ? (
        // Gêné, sourcils un peu relevés au milieu
        <>
          <Path d="M292 164 Q304 160 317 156" {...line(4, brown)} />
          <Path d="M351 156 Q364 160 376 164" {...line(4, brown)} />
        </>
      ) : mood === 'curious' ? (
        // Curieux, un sourcil levé
        <>
          <Path d="M292 160 Q304 150 316 156" {...line(3, '#8A4219')} />
          <Path d="M352 166 Q364 162 376 166" {...line(3, '#8A4219')} />
        </>
      ) : (
        <>
          <Path d="M292 166 Q304 160 316 164" {...line(3, '#8A4219')} />
          <Path d="M352 164 Q364 160 376 166" {...line(3, '#8A4219')} />
        </>
      )}

      {/* Bouche */}
      {mood === 'worried' ? (
        // Petite bouche tordue vers le bas
        <Path d="M318 238 Q326 228 334 234 Q342 240 350 232" {...line(3.4, brown)} />
      ) : mood === 'stressed' ? (
        // Dents serrées
        <>
          <Rect x={314} y={224} width={40} height={18} rx={8} fill="#FFFFFF" stroke={brown} strokeWidth={3} />
          <Path d="M316 233 L352 233 M324 225 L324 241 M334 225 L334 241 M344 225 L344 241" stroke={brown} strokeWidth={2} />
        </>
      ) : mood === 'panicked' ? (
        // Bouche grande ouverte
        <>
          <Ellipse cx={334} cy={238} rx={11} ry={14} fill={brown} />
          <Ellipse cx={334} cy={245} rx={7} ry={5} fill="#E9806E" />
        </>
      ) : mood === 'uneasy' ? (
        // Petite bouche droite
        <Path d="M322 233 L346 233" {...line(3.4, brown)} />
      ) : mood === 'awkward' ? (
        // Sourire en coin, un peu crispé
        <Path d="M318 232 Q330 238 340 234 Q346 232 350 226" {...line(3.4, brown)} />
      ) : mood === 'curious' ? (
        <Ellipse cx={334} cy={232} rx={5} ry={6} fill={brown} />
      ) : mood === 'celebrate' ? (
        <>
          <Path d="M316 224 Q334 250 352 224 Z" fill={brown} />
          <Path d="M326 238 Q334 244 342 238" {...line(3, '#E9806E')} />
        </>
      ) : (
        <>
          <Path d="M334 218 L334 226" {...line(2.4, brown)} />
          <Path d="M334 226 Q326 234 318 228 M334 226 Q342 234 350 228" {...line(2.4, brown)} />
          <Rect x={328} y={228} width={12} height={9} rx={2} fill="#FFFFFF" />
        </>
      )}
    </>
  )
}

// Grands yeux ronds avec de petites pupilles, quand il panique
function WideEyes() {
  return (
    <>
      <Ellipse cx={306} cy={188} rx={16} ry={18} fill="#FFFFFF" stroke={ink} strokeWidth={3.5} />
      <Ellipse cx={362} cy={188} rx={16} ry={18} fill="#FFFFFF" stroke={ink} strokeWidth={3.5} />
      <Circle cx={308} cy={190} r={5.5} fill={ink} />
      <Circle cx={360} cy={190} r={5.5} fill={ink} />
    </>
  )
}

// Une goutte de sueur, pointe vers le haut
function Drop({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  const h = 16 * scale
  const w = 10 * scale
  return (
    <>
      <Path
        d={`M${x} ${y - h} C ${x + w} ${y - h * 0.2}, ${x + w} ${y + h * 0.6}, ${x} ${y + h * 0.6} C ${x - w} ${y + h * 0.6}, ${x - w} ${y - h * 0.2}, ${x} ${y - h} Z`}
        fill={sweat}
        stroke={sweatLine}
        strokeWidth={2.5}
      />
      <Ellipse cx={x - w * 0.35} cy={y + h * 0.05} rx={2.5 * scale} ry={4 * scale} fill="#FFFFFF" />
    </>
  )
}

// Gouttes fixes et traits de choc, selon le niveau de stress
function Sweat({ stress }: { stress: number }) {
  if (stress === 0) {
    return null
  }
  return (
    <>
      {/* Toujours une goutte sur la tempe */}
      <Drop x={398} y={150} scale={stress === 3 ? 1.4 : 1.15} />
      {stress >= 2 && <Drop x={268} y={160} scale={stress === 3 ? 1.2 : 0.95} />}
      {stress === 3 && (
        <>
          <Drop x={286} y={122} scale={0.9} />
          {/* Traits de choc, comme dans les BD */}
          <Path
            d="M252 182 L232 176 M254 204 L234 208 M416 182 L436 176 M414 204 L434 208"
            {...line(4, ink)}
          />
        </>
      )}
    </>
  )
}

function Eyes({ lookAside, small }: { lookAside: boolean; small: boolean }) {
  const shift = lookAside ? 4 : 0
  const radiusX = small ? 11 : 13
  const radiusY = small ? 13 : 15

  return (
    <>
      <Ellipse cx={306 + shift} cy={188} rx={radiusX} ry={radiusY} fill={ink} />
      <Ellipse cx={362 + shift} cy={188} rx={radiusX} ry={radiusY} fill={ink} />
      <Circle cx={311 + shift} cy={182} r={4.5} fill="#FFFFFF" />
      <Circle cx={367 + shift} cy={182} r={4.5} fill="#FFFFFF" />
      <Circle cx={302 + shift} cy={194} r={2} fill="#FFFFFF" />
      <Circle cx={358 + shift} cy={194} r={2} fill="#FFFFFF" />
    </>
  )
}

// Écharpe aux couleurs de l'app, orange et bleu foncé
function Scarf() {
  return (
    <>
      <Path
        d="M286 254 C 310 268, 358 268, 382 254 L 384 270 C 358 284, 310 284, 284 270 Z"
        fill="#FFAD14"
      />
      <Path
        d="M296 262 L296 276 M314 266 L314 280 M354 266 L354 280 M372 262 L372 276"
        stroke="#0E1B3C"
        strokeWidth={3}
      />
      <Path d="M360 270 L376 318 L394 312 L372 268 Z" fill="#FFAD14" />
      <Path d="M366 284 L384 278 M371 298 L389 292" stroke="#0E1B3C" strokeWidth={3} />
    </>
  )
}

// Le gland qu'il tient dans ses pattes
function Acorn() {
  return (
    <>
      <Ellipse cx={334} cy={330} rx={24} ry={27} fill="#A86A34" />
      <Path
        d="M322 316 C 326 324, 324 340, 318 348"
        fill="none"
        stroke="#C98A4E"
        strokeWidth={5}
        strokeLinecap="round"
      />
      <Path d="M306 312 C 306 290, 362 290, 362 312 C 352 318, 316 318, 306 312 Z" fill="#6B3D1E" />
      <Path
        d="M314 300 L322 312 M326 296 L334 312 M340 296 L346 312 M352 302 L356 312"
        stroke="#8A5A33"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path d="M334 292 L336 282" stroke="#6B3D1E" strokeWidth={4} strokeLinecap="round" />
      <Ellipse cx={304} cy={326} rx={14} ry={11} fill={fur} />
      <Ellipse cx={364} cy={326} rx={14} ry={11} fill={fur} />
    </>
  )
}

// Réglages communs pour les traits (yeux fermés, sourcils, bouche)
function line(width: number, color: string = ink) {
  return {
    fill: 'none',
    stroke: color,
    strokeWidth: width,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }
}
