import { Pressable, StyleSheet, Text } from 'react-native'

import { colors, fonts } from '@/theme'

type Props = {
  label: string
  onPress: () => void
  disabled?: boolean
}

// Gros bouton orange (Créer mon compte, Se connecter)
export function PrimaryButton({ label, onPress, disabled = false }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    height: 65,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.orangeButton,
    shadowColor: '#C77D0D',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.13,
    shadowRadius: 13,
    elevation: 4,
  },
  pressed: {
    backgroundColor: '#FFB43D',
    transform: [{ translateY: 1 }],
  },
  disabled: {
    opacity: 0.65,
  },
  label: {
    color: colors.navy,
    fontFamily: fonts.balooBold,
    fontSize: 18,
  },
})
