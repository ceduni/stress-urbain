// Écran affiché après l'envoi d'un signalement.
// Il montre la référence du signalement et propose de revenir à l'accueil,
// de faire un autre signalement ou d'ouvrir la carte.

import { router, Stack } from 'expo-router'
import { useMemo } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ErrorMessage } from '@/components/ErrorMessage'
import { MascotCompanion } from '@/components/mascot/MascotCompanion'
import { mascotLines, pick, type MascotLine } from '@/components/mascot/mascotMessages'
import { getLastSubmittedReport } from '@/services/reportDraft'
import { cardShadow, colors, fonts } from '@/theme'

export default function ReportConfirmationScreen() {
  const insets = useSafeAreaInsets()
  const report = useMemo(() => getLastSubmittedReport(), [])

  // Noisette fait la fête
  const mascotLine = useMemo<MascotLine>(
    () => ({
      mood: 'celebrate',
      text: pick(
        report?.joinedPeopleCount
          ? mascotLines.doneJoined(report.joinedPeopleCount)
          : mascotLines.done,
      ),
    }),
    [report],
  )

  // dismissTo ferme les écrans du signalement et revient à l'accueil
  function goToHome() {
    router.dismissTo('/accueil')
  }

  function startNewReport() {
    router.dismissTo('/accueil')
    router.push('/signalement/localisation')
  }

  function openMap() {
    router.dismissTo('/accueil')
    router.replace('/carte')
  }

  // Lignes du résumé affiché dans la carte blanche
  const rows = report
    ? [
        { label: 'Problème', value: report.categoryName },
        { label: 'Zone', value: report.zoneName },
        ...(report.place ? [{ label: 'Lieu', value: report.place }] : []),
        { label: 'Référence', value: `#${report.reference}`, highlight: true },
      ]
    : []

  return (
    <View style={styles.screen}>
      {/* Pas de retour arrière, le signalement est déjà envoyé */}
      <Stack.Screen options={{ gestureEnabled: false }} />

      <View style={[styles.header, { paddingTop: insets.top + 18 }]}>
        <Text style={styles.headerTitle}>Confirmation</Text>
        <Text style={styles.headerSubtitle}>Signalement envoyé</Text>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 20 },
        ]}
      >
        {/* Noisette remplace l'icône de confirmation */}
        <View style={styles.mascot}>
          <MascotCompanion line={mascotLine} size={88} bubbleSide="right" />
        </View>

        {report?.joinedPeopleCount ? (
          // "Moi aussi" : on montre que la personne n'est pas seule
          <>
            <Text style={styles.title}>Merci, votre{'\n'}voix compte</Text>
            <Text style={styles.text}>
              Votre expérience a été ajoutée. Vous êtes maintenant {report.joinedPeopleCount}{' '}
              personnes à signaler ce problème.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.title}>Merci pour votre{'\n'}signalement</Text>
            <Text style={styles.text}>
              Votre signalement a été envoyé et sera analysé par les équipes municipales.
            </Text>
          </>
        )}

        {report && (
          <View style={styles.card}>
            {rows.map((row, index) => (
              <View key={row.label} style={[styles.row, index > 0 && styles.rowBorder]}>
                <Text style={styles.rowLabel}>{row.label}</Text>
                <Text style={[styles.rowValue, row.highlight && styles.rowValueHighlight]}>
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        )}

        {report?.photoError && (
          <ErrorMessage
            message={`Le signalement est bien enregistré, mais la photo n’a pas été envoyée. ${report.photoError}`}
          />
        )}

        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Votre signalement compte</Text>
          <Text style={styles.noticeText}>
            Les signalements des citoyens sont analysés ensemble pour repérer les endroits à
            améliorer en priorité.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={startNewReport}
          style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryPressed]}
        >
          <Text style={styles.primaryText}>Nouveau signalement</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={openMap} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Voir la carte</Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={goToHome} style={styles.linkButton}>
          <Text style={styles.linkText}>Retour à l’accueil</Text>
        </Pressable>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  mascot: {
    alignSelf: 'center',
    paddingRight: 30,
  },
  header: {
    alignItems: 'center',
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    backgroundColor: colors.orange,
  },
  headerTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 22,
  },
  headerSubtitle: {
    marginTop: 2,
    color: '#46516A',
    fontFamily: fonts.dmMedium,
    fontSize: 12,
  },
  content: {
    alignItems: 'stretch',
    gap: 16,
    paddingTop: 28,
    paddingHorizontal: 20,
  },
  title: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 25,
    lineHeight: 32,
    textAlign: 'center',
  },
  text: {
    color: '#68758D',
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  card: {
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 14,
  },
  rowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowLabel: {
    color: colors.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
  },
  rowValue: {
    flexShrink: 1,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13,
    textAlign: 'right',
  },
  rowValueHighlight: {
    color: '#E89A00',
  },
  notice: {
    gap: 6,
    padding: 16,
    borderRadius: 16,
    backgroundColor: '#E8F1FC',
  },
  noticeTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16.5,
  },
  noticeText: {
    color: '#2F5DA8',
    fontFamily: fonts.dmRegular,
    fontSize: 14.5,
    lineHeight: 21,
  },
  primaryButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    borderRadius: 18,
    backgroundColor: colors.orangeButton,
  },
  primaryPressed: {
    backgroundColor: '#FFB43D',
  },
  primaryText: {
    color: colors.navy,
    fontFamily: fonts.balooBold,
    fontSize: 17,
  },
  secondaryButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  secondaryText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
  linkButton: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  linkText: {
    color: '#68758D',
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
})
