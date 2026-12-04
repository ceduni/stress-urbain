import { router } from 'expo-router'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'

import { colors, fonts } from '@/theme'

type Props = {
  message: string
  isError?: boolean
}

// Écran affiché pendant le chargement du compte, ou en cas d'erreur
export function LoadingState({ message, isError = false }: Props) {
  return (
    <View style={styles.container}>
      {!isError && <ActivityIndicator color={colors.orange} />}

      <Text
        accessibilityRole={isError ? 'alert' : undefined}
        style={styles.text}
      >
        {message}
      </Text>

      {isError && (
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={() => router.replace('/connexion')}
        >
          <Text style={styles.buttonText}>Aller à la connexion</Text>
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: colors.background,
  },
  text: {
    color: colors.text,
    fontFamily: fonts.dmMedium,
    fontSize: 15,
    textAlign: 'center',
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: colors.navy,
  },
  buttonText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
})
