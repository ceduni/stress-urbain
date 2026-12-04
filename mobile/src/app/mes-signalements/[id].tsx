// Écran de détail d'un signalement de l'utilisateur.
// Il montre le statut, le lieu sur une petite carte, les réponses et les photos.
// L'id du signalement vient de l'adresse de l'écran, par exemple /mes-signalements/42.

import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import MapView, { Marker } from 'react-native-maps'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ErrorMessage } from '@/components/ErrorMessage'
import { ReportHeader } from '@/components/ReportHeader'
import { ApiError } from '@/services/authApi'
import {
  getReport,
  photoUri,
  statusColors,
  statusLabels,
  type ReportDetail,
} from '@/services/reportApi'
import { cardShadow, colors, fonts } from '@/theme'

// Titres des groupes de réponses, selon la section de la question
const sectionTitles: Record<string, string> = {
  common: 'Votre ressenti',
  category: 'À propos du problème',
  zone: 'À propos du lieu',
}

export default function ReportDetailScreen() {
  const insets = useSafeAreaInsets()
  const { id } = useLocalSearchParams<{ id: string }>()

  const [report, setReport] = useState<ReportDetail | null>(null)
  const [errorMessage, setErrorMessage] = useState('')

  // Charge le signalement au moment où l'écran s'ouvre
  useEffect(() => {
    let isActive = true

    getReport(id)
      .then((result) => {
        if (isActive) {
          setReport(result.report)
        }
      })
      .catch((error: unknown) => {
        if (!isActive) {
          return
        }
        if (error instanceof ApiError && error.status === 401) {
          router.replace('/connexion')
          return
        }
        setErrorMessage(
          error instanceof ApiError ? error.message : 'Impossible de charger ce signalement.',
        )
      })

    return () => {
      isActive = false
    }
  }, [id])

  const status = report ? statusColors[report.status] : null
  // Range les réponses par section, et enlève les sections vides
  const sections = report
    ? ['common', 'category', 'zone']
        .map((section) => ({
          section,
          answers: report.answers.filter((answer) => answer.section === section),
        }))
        .filter((group) => group.answers.length > 0)
    : []

  return (
    <View style={styles.screen}>
      <ReportHeader
        title={report ? `#${report.reference}` : 'Signalement'}
        subtitle="Détail du signalement"
        backLabel="Retour"
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/mes-signalements'))}
      />

      {!report && !errorMessage && <ActivityIndicator style={styles.loader} color={colors.orange} />}

      {errorMessage !== '' && (
        <View style={styles.content}>
          <ErrorMessage message={errorMessage} />
        </View>
      )}

      {report && status && (
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, 16) + 16 },
          ]}
        >
          <View style={styles.card}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{report.categoryName}</Text>
              <Text
                style={[styles.status, { backgroundColor: status.background, color: status.text }]}
              >
                {statusLabels[report.status]}
              </Text>
            </View>

            <Row label="Zone" value={report.zoneName ?? 'Non précisée'} />
            {report.featureName && <Row label="Lieu" value={report.featureName} />}
            {report.addressLabel && <Row label="Adresse" value={report.addressLabel} />}
            <Row label="Intensité du stress" value={`${report.stressLevel} sur 5`} />
            <Row
              label="Envoyé le"
              value={new Date(report.createdAt).toLocaleString('fr-CA', {
                dateStyle: 'long',
                timeStyle: 'short',
              })}
            />
          </View>

          <View style={styles.mapCard}>
            {/* Petite carte fixe qui montre où le signalement a été fait */}
            <MapView
              style={styles.map}
              pointerEvents="none"
              initialRegion={{
                latitude: report.latitude,
                longitude: report.longitude,
                latitudeDelta: 0.003,
                longitudeDelta: 0.003,
              }}
            >
              <Marker coordinate={{ latitude: report.latitude, longitude: report.longitude }} />
            </MapView>
          </View>

          {report.photos.map((photo) => (
            <Image
              key={photo.id}
              source={{ uri: photoUri(photo.url) }}
              style={styles.photo}
              accessibilityLabel="Photo du signalement"
            />
          ))}

          {report.description && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Description</Text>
              <Text style={styles.description}>{report.description}</Text>
            </View>
          )}

          {sections.map((group) => (
            <View key={group.section} style={styles.card}>
              <Text style={styles.sectionTitle}>{sectionTitles[group.section]}</Text>

              {group.answers.map((answer) => (
                <View key={answer.code} style={styles.answer}>
                  <Text style={styles.answerLabel}>{answer.label}</Text>
                  <Text style={styles.answerValue}>{answer.displayValue}</Text>
                </View>
              ))}
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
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
  content: {
    gap: 14,
    padding: 18,
  },
  card: {
    gap: 4,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 20,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 6,
  },
  title: {
    flex: 1,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
  status: {
    overflow: 'hidden',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    fontFamily: fonts.dmBold,
    fontSize: 11,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 9,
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
    color: colors.text,
    fontFamily: fonts.dmBold,
    fontSize: 13,
    textAlign: 'right',
  },
  mapCard: {
    height: 170,
    overflow: 'hidden',
    borderWidth: 4,
    borderColor: colors.white,
    borderRadius: 20,
    backgroundColor: '#DCE4E9',
  },
  map: {
    flex: 1,
  },
  photo: {
    width: '100%',
    height: 220,
    borderRadius: 20,
    backgroundColor: '#E3EBF5',
  },
  sectionTitle: {
    marginBottom: 6,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  description: {
    color: colors.text,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 20,
  },
  answer: {
    gap: 3,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  answerLabel: {
    color: colors.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 12.5,
  },
  answerValue: {
    color: colors.text,
    fontFamily: fonts.dmBold,
    fontSize: 13.5,
  },
})
