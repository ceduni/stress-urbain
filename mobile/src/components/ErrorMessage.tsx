import { StyleSheet, Text } from 'react-native'

import { colors, fonts } from '@/theme'

// Encadré rouge pour afficher une erreur renvoyée par l'API
export function ErrorMessage({ message }: { message: string }) {
  return (
    <Text accessibilityRole="alert" style={styles.message}>
      {message}
    </Text>
  )
}

const styles = StyleSheet.create({
  message: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.errorBorder,
    borderRadius: 12,
    backgroundColor: colors.errorBackground,
    color: colors.errorText,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 20,
  },
})
