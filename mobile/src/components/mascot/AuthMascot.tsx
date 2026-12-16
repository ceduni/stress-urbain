// Noisette dans l'en-tête des écrans Se connecter et Créer un compte.
// Elle réagit à ce que fait la personne (champ choisi, erreur) avec une humeur
// et une petite phrase dans une bulle au-dessus d'elle.
// Quand on tape le mot de passe, elle ferme les yeux pour ne pas regarder.

import { useEffect, useRef, useState } from 'react'
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native'

import { fonts } from '@/theme'
import { Squirrel, type SquirrelMood } from './Squirrel'

type Props = {
  text: string
  mood: SquirrelMood
  size?: number
}

export function AuthMascot({ text, mood, size = 78 }: Props) {
  const [bounceKey, setBounceKey] = useState(0)
  const bubbleOpacity = useRef(new Animated.Value(0)).current

  // La bulle réapparaît en fondu à chaque nouvelle phrase
  useEffect(() => {
    bubbleOpacity.setValue(0)
    Animated.timing(bubbleOpacity, { toValue: 1, duration: 220, useNativeDriver: true }).start()
  }, [text, bubbleOpacity])

  return (
    <View style={styles.container} pointerEvents="box-none">
      <Animated.View style={[styles.bubble, { opacity: bubbleOpacity }]} accessibilityLiveRegion="polite">
        <Text style={styles.bubbleText}>{text}</Text>
        <View style={styles.bubbleTail} />
      </Animated.View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Toucher Noisette"
        onPress={() => setBounceKey((key) => key + 1)}
        hitSlop={6}
      >
        <Squirrel mood={mood} size={size} bounceKey={bounceKey} />
      </Pressable>
    </View>
  )
}

// Phrases et humeurs de Noisette sur ces deux écrans
export type AuthField = 'name' | 'email' | 'password' | null

export function authMascotLine(
  screen: 'login' | 'register',
  field: AuthField,
  hasError: boolean,
): { text: string; mood: SquirrelMood } {
  if (hasError) {
    return screen === 'login'
      ? { text: 'Oups ! On vérifie et on réessaie ?', mood: 'worried' }
      : { text: 'Oups, il manque un petit quelque chose.', mood: 'worried' }
  }
  if (field === 'password') {
    return { text: 'Je ferme les yeux, promis !', mood: 'calm' }
  }
  if (field === 'email') {
    return { text: 'Ton adresse courriel, s’il te plaît.', mood: 'curious' }
  }
  if (field === 'name') {
    return { text: 'Enchanté ! Moi, c’est Noisette.', mood: 'curious' }
  }
  return screen === 'login'
    ? { text: 'Content de te revoir !', mood: 'happy' }
    : { text: 'Bienvenue ! Je vais t’accompagner.', mood: 'happy' }
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  bubble: {
    maxWidth: 150,
    marginBottom: 6,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
  },
  bubbleText: {
    color: '#232F49',
    fontFamily: fonts.dmMedium,
    fontSize: 12.5,
    lineHeight: 17,
    textAlign: 'center',
  },
  bubbleTail: {
    position: 'absolute',
    bottom: -5,
    alignSelf: 'center',
    width: 10,
    height: 10,
    backgroundColor: '#FFFFFF',
    transform: [{ rotate: '45deg' }],
  },
})
