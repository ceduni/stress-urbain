// Noisette avec sa bulle de texte.
// L'écran lui donne une phrase et une humeur selon ce que fait la personne.
// Quand on touche Noisette, il saute et dit une petite phrase drôle, puis
// revient à sa phrase normale. La bulle se ferme avec la petite croix.

import { X } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'

import { colors, fonts } from '@/theme'

import { mascotLines, pick, type MascotLine } from './mascotMessages'
import { Squirrel } from './Squirrel'

type Props = {
  line: MascotLine
  size?: number
  // La bulle se place à gauche ou à droite de Noisette
  bubbleSide?: 'left' | 'right'
  // Ferme la bulle toute seule après ce délai (en ms), pour ne pas cacher l'écran
  autoHideMs?: number
}

export function MascotCompanion({ line, size = 64, bubbleSide = 'left', autoHideMs }: Props) {
  const [bounceKey, setBounceKey] = useState(0)
  const [tapText, setTapText] = useState<string | null>(null)
  const [isBubbleOpen, setIsBubbleOpen] = useState(true)
  const bubbleOpacity = useRef(new Animated.Value(0)).current
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const text = tapText ?? line.text

  // Une nouvelle phrase rouvre la bulle, avec un petit saut pour attirer l'oeil
  useEffect(() => {
    setIsBubbleOpen(true)
    setTapText(null)
    setBounceKey((key) => key + 1)
  }, [line.text])

  // Apparition douce de la bulle à chaque nouveau texte
  useEffect(() => {
    if (!isBubbleOpen) {
      return
    }
    bubbleOpacity.setValue(0)
    Animated.timing(bubbleOpacity, { toValue: 1, duration: 250, useNativeDriver: true }).start()
  }, [text, isBubbleOpen, bubbleOpacity])

  // Fermeture automatique de la bulle
  useEffect(() => {
    if (!autoHideMs || !isBubbleOpen) {
      return
    }
    const timer = setTimeout(() => setIsBubbleOpen(false), autoHideMs)
    return () => clearTimeout(timer)
  }, [autoHideMs, isBubbleOpen, text])

  useEffect(() => {
    return () => {
      if (tapTimer.current) {
        clearTimeout(tapTimer.current)
      }
    }
  }, [])

  // On touche Noisette : un saut et une phrase pour faire sourire.
  // Pas de blague quand la personne est très stressée.
  function onPressSquirrel() {
    setBounceKey((key) => key + 1)
    setIsBubbleOpen(true)

    if (line.mood === 'calm' || line.mood === 'stressed' || line.mood === 'panicked') {
      return
    }

    setTapText(pick(mascotLines.tap))
    if (tapTimer.current) {
      clearTimeout(tapTimer.current)
    }
    tapTimer.current = setTimeout(() => setTapText(null), 4000)
  }

  const bubble = isBubbleOpen && (
    <Animated.View
      style={[
        styles.bubble,
        bubbleSide === 'left' ? styles.bubbleLeft : styles.bubbleRight,
        { opacity: bubbleOpacity },
      ]}
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.bubbleText}>{text}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Fermer la bulle"
        hitSlop={10}
        onPress={() => setIsBubbleOpen(false)}
        style={styles.closeButton}
      >
        <X size={12} color="#8A8FA3" />
      </Pressable>
    </Animated.View>
  )

  return (
    <View
      style={[styles.row, bubbleSide === 'right' && styles.rowReverse]}
      pointerEvents="box-none"
    >
      {bubble}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Toucher Noisette"
        onPress={onPressSquirrel}
        hitSlop={6}
      >
        <Squirrel mood={line.mood} size={size} bounceKey={bounceKey} />
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
  },
  rowReverse: {
    flexDirection: 'row-reverse',
  },
  bubble: {
    flexShrink: 1,
    maxWidth: 220,
    marginBottom: 18,
    paddingVertical: 9,
    paddingLeft: 12,
    paddingRight: 26,
    borderWidth: 1,
    borderColor: '#E4DED1',
    backgroundColor: colors.white,
    shadowColor: '#0E1A3D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
  },
  // Le coin le plus proche de Noisette est pointu, comme une bulle de BD
  bubbleLeft: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 4,
  },
  bubbleRight: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 16,
  },
  bubbleText: {
    color: colors.navy,
    fontFamily: fonts.dmMedium,
    fontSize: 13.5,
    lineHeight: 18,
  },
  closeButton: {
    position: 'absolute',
    top: 7,
    right: 8,
  },
})
