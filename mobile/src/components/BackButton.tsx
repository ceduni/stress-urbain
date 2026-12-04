import { Pressable, StyleSheet } from 'react-native'

import {
  FlecheRetour,
} from '@/assets/icons'
import { colors } from '@/theme'

type Props = {
  onPress: () => void
  label: string
}

// Bouton carré de retour, en haut à gauche des écrans bleu foncé
export function BackButton({ onPress, label }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
      ]}
    >
      <FlecheRetour />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    width: 45,
    height: 45,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.navyButton,
  },
  pressed: {
    backgroundColor: '#3A4D72',
    transform: [{ translateY: 1 }],
  },
})
