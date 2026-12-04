import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { FlecheRetour } from '@/assets/icons'
import { colors, fonts } from '@/theme'

type Props = {
  title: string
  subtitle?: string
  step?: string
  backLabel: string
  onBack: () => void
}

// En-tête orange avec un bouton retour.
// Utilisé pour les étapes du signalement (avec le numéro d'étape) et les écrans de suivi.
export function ReportHeader({
  title,
  subtitle = 'Nouveau signalement',
  step,
  backLabel,
  onBack,
}: Props) {
  const insets = useSafeAreaInsets()

  return (
    <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        hitSlop={6}
        onPress={onBack}
        style={styles.backButton}
      >
        {/* La flèche du SVG est blanche, d'où le rond bleu foncé */}
        <FlecheRetour width={18} height={18} />
      </Pressable>

      <View style={styles.titles}>
        <Text style={styles.subtitle}>{subtitle}</Text>
        <Text style={styles.title}>{title}</Text>
      </View>

      {step && <Text style={styles.step}>{step}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    backgroundColor: colors.orange,
  },
  backButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: colors.navy,
  },
  titles: {
    flex: 1,
  },
  subtitle: {
    color: '#46516A',
    fontFamily: fonts.dmMedium,
    fontSize: 12,
  },
  title: {
    marginTop: 3,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 24,
    lineHeight: 28,
  },
  step: {
    overflow: 'hidden',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: colors.navy,
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 12,
  },
})
