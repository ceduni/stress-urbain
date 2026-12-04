// Écran Mes signalements, la liste de tous les signalements de l'utilisateur.
// On peut tirer la liste vers le bas pour la recharger.

import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ErrorMessage } from '@/components/ErrorMessage'
import { ReportCard } from '@/components/ReportCard'
import { ReportHeader } from '@/components/ReportHeader'
import { ApiError } from '@/services/authApi'
import { getMyReports, type ReportSummary } from '@/services/reportApi'
import { colors, fonts } from '@/theme'

export default function MyReportsScreen() {
  const insets = useSafeAreaInsets()

  const [reports, setReports] = useState<ReportSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  // Charge jusqu'à 100 signalements. Si la session a expiré, retour à la connexion.
  const loadReports = useCallback(async () => {
    try {
      const result = await getMyReports(100)
      setReports(result.reports)
      setErrorMessage('')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace('/connexion')
        return
      }
      setErrorMessage('Impossible de charger vos signalements.')
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [])

  // Recharge la liste chaque fois qu'on revient sur cet écran
  useFocusEffect(
    useCallback(() => {
      void loadReports()
    }, [loadReports]),
  )

  return (
    <View style={styles.screen}>
      <ReportHeader
        title="Mes signalements"
        subtitle="Votre historique"
        backLabel="Retour à l’accueil"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/accueil'))}
      />

      {isLoading ? (
        <ActivityIndicator style={styles.loader} color={colors.orange} />
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(report) => report.id}
          renderItem={({ item }) => <ReportCard report={item} />}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: Math.max(insets.bottom, 16) + 16 },
          ]}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              tintColor={colors.orange}
              onRefresh={() => {
                setIsRefreshing(true)
                void loadReports()
              }}
            />
          }
          ListHeaderComponent={
            errorMessage ? (
              <ErrorMessage message={errorMessage} />
            ) : (
              <Text style={styles.count}>
                {reports.length} signalement{reports.length > 1 ? 's' : ''}
              </Text>
            )
          }
          ListEmptyComponent={
            errorMessage ? undefined : (
              <Text style={styles.empty}>Vous n’avez encore envoyé aucun signalement.</Text>
            )
          }
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loader: {
    marginTop: 40,
  },
  list: {
    gap: 12,
    padding: 18,
  },
  count: {
    color: colors.muted,
    fontFamily: fonts.dmMedium,
    fontSize: 13,
  },
  empty: {
    marginTop: 30,
    color: '#68758D',
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    textAlign: 'center',
  },
})
