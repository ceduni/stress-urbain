import type { ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BackButton } from '@/components/BackButton'
import { colors, fonts } from '@/theme'

type Props = {
  title: string
  subtitle: string
  onBack: () => void
  children: ReactNode
  // Noisette, affichée à droite de l'en-tête, assise sur le panneau
  mascot?: ReactNode
}

// Mise en page commune aux écrans Créer un compte et Se connecter.
// En-tête bleu foncé, puis panneau clair qui défile au-dessus du clavier.
export function AuthLayout({ title, subtitle, onBack, children, mascot }: Props) {
  const insets = useSafeAreaInsets()

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        bounces={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={[styles.header, { paddingTop: insets.top + 13 }]}>
          <BackButton label="Retour à la page d’accès" onPress={onBack} />

          <View style={styles.accent} />

          <Text style={styles.title}>{title}</Text>
          {/* Avec Noisette à droite, le sous-titre laisse de la place pour elle */}
          <Text style={[styles.subtitle, mascot ? styles.subtitleWithMascot : null]}>{subtitle}</Text>

          {mascot && (
            <View style={styles.mascot} pointerEvents="box-none">
              {mascot}
            </View>
          )}
        </View>

        <View
          style={[
            styles.panel,
            { paddingBottom: Math.max(insets.bottom, 16) + 24 },
          ]}
        >
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.navy,
  },
  scrollContent: {
    flexGrow: 1,
  },
  header: {
    paddingHorizontal: 15,
    paddingBottom: 44,
  },
  mascot: {
    position: 'absolute',
    right: 14,
    bottom: 20,
  },
  accent: {
    width: 42,
    height: 4,
    marginTop: 8,
    marginLeft: 3,
    borderRadius: 2,
    backgroundColor: colors.orangeButton,
  },
  title: {
    marginTop: 21,
    marginLeft: 3,
    color: colors.white,
    fontFamily: fonts.balooExtraBold,
    fontSize: 34,
    lineHeight: 40,
  },
  subtitle: {
    marginTop: 14,
    marginLeft: 3,
    color: colors.mutedBlue,
    fontFamily: fonts.dmMedium,
    fontSize: 15.5,
    lineHeight: 26,
  },
  subtitleWithMascot: {
    paddingRight: 124,
  },
  panel: {
    flex: 1,
    gap: 23,
    marginTop: -22,
    paddingTop: 39,
    paddingHorizontal: 14,
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    backgroundColor: colors.background,
  },
})
