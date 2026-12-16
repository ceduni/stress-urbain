// Écran d'accueil de l'utilisateur connecté.
// Il affiche le bouton Nouveau signalement, les compteurs (envoyés, en cours, résolus)
// et les 3 derniers signalements de la personne.

import { router, useFocusEffect } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BottomNavigation } from '@/components/BottomNavigation'
import { LoadingState } from '@/components/LoadingState'
import { ReportCard } from '@/components/ReportCard'
import { MascotCompanion } from '@/components/mascot/MascotCompanion'
import { mascotLines, pick, type MascotLine } from '@/components/mascot/mascotMessages'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { getMyReports, type ReportSummary } from '@/services/reportApi'
import { colors, fonts } from '@/theme'

type Statistics = {
  total: number
  open: number
  resolved: number
}

// Couleurs propres à la nouvelle version
const ui = {
  background: '#F7F4EE',
  line: '#EFEBE2',
  muted: '#6B7186',
  accentText: '#C77A00',
  eyebrow: '#7A4E00',
  skyline: '#F29A00',
}

// Hauteurs des immeubles de la silhouette de ville (décor seulement)
const skyline = [
  { flex: 1, height: 16 },
  { flex: 1, height: 30 },
  { flex: 1.3, height: 22 },
  { flex: 0.8, height: 40 },
  { flex: 1, height: 18 },
  { flex: 1.4, height: 34 },
  { flex: 1, height: 24 },
  { flex: 1, height: 44 },
  { flex: 1.2, height: 20 },
]

export default function HomeScreen() {
  const insets = useSafeAreaInsets()
  const { user, isLoading, errorMessage } = useCurrentUser(
    'Impossible de charger votre compte pour le moment.',
  )

  const [recentReports, setRecentReports] = useState<ReportSummary[]>([])
  const [counts, setCounts] = useState<Statistics>({ total: 0, open: 0, resolved: 0 })
  const [isLoadingReports, setIsLoadingReports] = useState(true)
  const [reportsError, setReportsError] = useState('')

  // Recharge les signalements à chaque retour sur l'accueil,
  // par exemple après l'envoi d'un nouveau signalement
  useFocusEffect(
    useCallback(() => {
      let isActive = true

      getMyReports(3)
        .then((result) => {
          if (isActive) {
            setRecentReports(result.reports)
            setCounts(result.statistics)
            setReportsError('')
          }
        })
        .catch(() => {
          if (isActive) {
            setReportsError('Impossible de charger vos signalements.')
          }
        })
        .finally(() => {
          if (isActive) {
            setIsLoadingReports(false)
          }
        })

      return () => {
        isActive = false
      }
    }, []),
  )

  // Ce que dit Noisette sur l'accueil, avec le prénom et les compteurs
  const firstName = user?.fullName.split(' ')[0] ?? ''
  const mascotLine = useMemo<MascotLine>(
    () => ({
      mood: 'happy',
      text: pick(mascotLines.home(firstName, counts)),
    }),
    [firstName, counts],
  )

  // Les trois compteurs, avec la couleur de leur pastille
  const statistics = [
    { label: 'Envoyés', value: counts.total, color: colors.navy },
    { label: 'En cours', value: counts.open, color: '#F29A00' },
    { label: 'Résolus', value: counts.resolved, color: '#1F9D6B' },
  ]

  if (isLoading) {
    return <LoadingState message="Chargement de votre compte…" />
  }

  if (errorMessage || !user) {
    return (
      <LoadingState
        isError
        message={errorMessage || 'Aucun utilisateur connecté.'}
      />
    )
  }

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 12 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Salutation + avatar */}
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.greeting}>Bonjour,</Text>
            <Text style={styles.name} numberOfLines={1}>
              {user.fullName}
            </Text>
          </View>

          <View
            style={styles.avatar}
            accessibilityLabel={`Profil de ${user.fullName}`}
          >
            <Text style={styles.avatarEmoji}>😊</Text>
          </View>
        </View>

        {/* Noisette, l'écureuil qui accompagne la personne */}
        {!isLoadingReports && (
          <View style={styles.mascot}>
            <MascotCompanion line={mascotLine} size={80} />
          </View>
        )}

        {/* Carte Nouveau signalement */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Nouveau signalement"
          onPress={() => router.push('/signalement/localisation')}
          style={({ pressed }) => [styles.hero, pressed && styles.heroPressed]}
        >
          <Text style={styles.heroEyebrow}>Nouveau signalement</Text>
          <Text style={styles.heroTitle}>Un problème ? Signalez-le.</Text>
          <Text style={styles.heroText}>Aidez à améliorer votre quartier.</Text>

          <View style={styles.heroPlus}>
            <Text style={styles.heroPlusText}>+</Text>
          </View>

          <View style={styles.skyline} pointerEvents="none">
            {skyline.map((building, index) => (
              <View
                key={index}
                style={[styles.building, { flex: building.flex, height: building.height }]}
              />
            ))}
          </View>
        </Pressable>

        {/* Compteurs */}
        <View style={styles.statistics}>
          {statistics.map(({ label, value, color }, index) => (
            <View
              key={label}
              style={[styles.statistic, index === 1 && styles.statisticMiddle]}
            >
              <Text style={styles.statisticValue}>{value}</Text>
              <View style={styles.statisticLabelRow}>
                <View style={[styles.statisticDot, { backgroundColor: color }]} />
                <Text style={styles.statisticLabel}>{label}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.recentHeader}>
          <Text style={styles.recentTitle}>Mes signalements récents</Text>

          {counts.total > 0 && (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.push('/mes-signalements')}
            >
              <Text style={styles.seeAll}>Voir tout</Text>
            </Pressable>
          )}
        </View>

        {isLoadingReports ? (
          <ActivityIndicator color={colors.orange} />
        ) : reportsError ? (
          <Text style={styles.emptyText}>{reportsError}</Text>
        ) : recentReports.length === 0 ? (
          <View style={styles.emptyReports}>
            <Text style={styles.emptyTitle}>Aucun signalement pour le moment</Text>
            <Text style={styles.emptyText}>
              Vos signalements récents apparaîtront ici après votre premier
              signalement.
            </Text>
          </View>
        ) : (
          <View style={styles.recentList}>
            {recentReports.map((report) => (
              <ReportCard key={report.id} report={report} />
            ))}
          </View>
        )}
      </ScrollView>

      <BottomNavigation active="accueil" />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ui.background,
  },
  content: {
    gap: 18,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },

  // Salutation
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 4,
  },
  headerText: {
    flex: 1,
  },
  greeting: {
    color: ui.muted,
    fontFamily: fonts.dmMedium,
    fontSize: 15,
  },
  name: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 32,
    lineHeight: 40,
  },
  avatar: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    backgroundColor: colors.navy,
  },
  avatarEmoji: {
    fontSize: 22,
  },

  // Carte Nouveau signalement
  hero: {
    minHeight: 196,
    overflow: 'hidden',
    gap: 6,
    paddingTop: 22,
    paddingHorizontal: 22,
    paddingBottom: 60,
    borderRadius: 28,
    backgroundColor: colors.orange,
  },
  heroPressed: {
    opacity: 0.92,
  },
  heroEyebrow: {
    color: ui.eyebrow,
    fontFamily: fonts.dmBold,
    fontSize: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  heroTitle: {
    maxWidth: 220,
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 28,
    lineHeight: 35,
  },
  heroText: {
    maxWidth: 220,
    color: colors.navy,
    fontFamily: fonts.dmMedium,
    fontSize: 14,
    lineHeight: 19,
  },
  heroPlus: {
    position: 'absolute',
    top: 22,
    right: 20,
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 28,
    backgroundColor: colors.navy,
  },
  heroPlusText: {
    color: colors.orange,
    fontFamily: fonts.dmBold,
    fontSize: 32,
    lineHeight: 40,
  },
  skyline: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 46,
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  building: {
    backgroundColor: ui.skyline,
  },

  // Compteurs
  mascot: {
    alignItems: 'flex-end',
    marginTop: -6,
    marginBottom: -10,
  },
  statistics: {
    flexDirection: 'row',
    paddingVertical: 16,
    paddingHorizontal: 8,
    borderRadius: 22,
    backgroundColor: colors.white,
  },
  statistic: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statisticMiddle: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: ui.line,
  },
  statisticValue: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 30,
    lineHeight: 38,
  },
  statisticLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statisticDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statisticLabel: {
    color: ui.muted,
    fontFamily: fonts.dmMedium,
    fontSize: 13,
  },

  // Signalements récents
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  recentTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 19,
  },
  seeAll: {
    color: ui.accentText,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  recentList: {
    gap: 10,
  },

  // Aucun signalement
  emptyReports: {
    gap: 8,
    paddingVertical: 24,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#D6D0C2',
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  emptyTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
    textAlign: 'center',
  },
  emptyText: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
})
