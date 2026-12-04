// Étape 3 du signalement, choisir la catégorie du problème.
// Les catégories proposées dépendent de la zone choisie à l'étape 2.

import { router } from 'expo-router'
import {
  ArrowRight,
  Bus,
  Check,
  ChevronLeft,
  MapPin,
  TrainFront,
  type LucideIcon,
} from 'lucide-react-native'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { getCategoryIcon } from '@/components/categoryIcons'
import { ErrorMessage } from '@/components/ErrorMessage'
import { LoadingState } from '@/components/LoadingState'
import { ApiError } from '@/services/authApi'
import { getReportDraft, updateReportDraft } from '@/services/reportDraft'
import {
  getZoneCategories,
  type ContextSubtype,
  type ProblemCategory,
} from '@/services/zoneApi'
import { colors, fonts } from '@/theme'

// Couleurs propres à la nouvelle version (à déplacer dans theme.ts si on garde ce style partout)
const ui = {
  background: '#F7F4EE',
  line: '#E4DED1',
  neutralIcon: '#F2EEE5',
  selectedBackground: '#FFF7E6',
  muted: '#6B7186',
  accentText: '#C77A00',
  orangeIcon: '#E08A00',
}

const TOTAL_STEPS = 4
const CURRENT_STEP = 3


// Vrai si la requête a été annulée exprès
function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError'
}

export default function ReportCategoryScreen() {
  const insets = useSafeAreaInsets()
  const selectedContext = useMemo(() => getReportDraft().selectedContext, [])

  // Une station de transport choisie à la main ne précise pas
  // s'il s'agit d'un autobus ou d'un métro, on le demande
  const needsTransportChoice =
    selectedContext?.zoneCode === 'transit_station' && selectedContext.contextSubtype === 'all'

  const [selectedTransportSubtype, setSelectedTransportSubtype] = useState<ContextSubtype | ''>('')
  const [categories, setCategories] = useState<ProblemCategory[]>([])
  const [selectedCategoryCode, setSelectedCategoryCode] = useState(
    () => getReportDraft().selectedCategory?.code ?? '',
  )
  const [isLoading, setIsLoading] = useState(false)
  const [loadingError, setLoadingError] = useState('')

  const effectiveSubtype: ContextSubtype | '' = needsTransportChoice
    ? selectedTransportSubtype
    : (selectedContext?.contextSubtype ?? '')

  const selectedCategory =
    categories.find((category) => category.code === selectedCategoryCode) ?? null

  // Charge les catégories de la zone. Pour une station choisie à la main,
  // on attend d'abord que la personne dise si c'est un bus ou un métro.
  useEffect(() => {
    if (!selectedContext || !effectiveSubtype) {
      setCategories([])
      setIsLoading(false)
      return
    }

    const zoneCode = selectedContext.zoneCode
    const subtype: ContextSubtype = effectiveSubtype
    const controller = new AbortController()

    async function loadCategories() {
      setIsLoading(true)
      setLoadingError('')
      setCategories([])

      try {
        const result = await getZoneCategories(zoneCode, subtype, controller.signal)

        if (!controller.signal.aborted) {
          setCategories(result.categories)
        }
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) {
          return
        }

        if (error instanceof ApiError && error.status === 401) {
          router.replace('/connexion')
          return
        }

        setLoadingError(
          error instanceof ApiError ? error.message : 'Impossible de charger les catégories.',
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    }

    void loadCategories()

    return () => {
      controller.abort()
    }
  }, [selectedContext, effectiveSubtype])

  // Choix bus ou métro. On efface la catégorie choisie, car la liste change.
  function chooseTransportSubtype(subtype: 'bus' | 'metro_rail') {
    setSelectedTransportSubtype(subtype)
    setSelectedCategoryCode('')
  }

  // Bouton Continuer. On garde la catégorie dans le brouillon et on passe à l'étape 4.
  function saveCategory() {
    if (!selectedCategory || !selectedContext || !effectiveSubtype) {
      return
    }

    updateReportDraft({
      selectedContext: { ...selectedContext, contextSubtype: effectiveSubtype },
      selectedCategory,
    })

    router.push('/signalement/ressenti')
  }

  if (!selectedContext) {
    return <LoadingState isError message="Aucun contexte n’a été sélectionné." />
  }

  return (
    <View style={styles.screen}>
      {/* En-tête : retour + barre de progression */}
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retour au choix de la zone"
          hitSlop={6}
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <ChevronLeft size={24} color={colors.navy} />
        </Pressable>

        <View
          style={styles.progress}
          accessibilityRole="progressbar"
          accessibilityLabel={`Étape ${CURRENT_STEP} sur ${TOTAL_STEPS}`}
        >
          {Array.from({ length: TOTAL_STEPS }).map((_, index) => (
            <View
              key={index}
              style={[styles.progressSegment, index < CURRENT_STEP && styles.progressSegmentDone]}
            />
          ))}
        </View>

        <Text style={styles.stepText}>
          {CURRENT_STEP}/{TOTAL_STEPS}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={styles.title}>Que souhaitez-vous signaler ?</Text>

          {/* Rappel du contexte (affichage seulement) */}
          <View style={styles.contextChip}>
            <MapPin size={16} color={ui.orangeIcon} />
            <Text style={styles.contextChipText} numberOfLines={1}>
              {selectedContext.zoneName}
            </Text>
          </View>
        </View>

        {needsTransportChoice && (
          <View style={styles.transportSection}>
            <Text style={styles.sectionTitle}>Quel type de transport ?</Text>

            <View style={styles.transportOptions}>
              <TransportButton
                label="Autobus"
                Icon={Bus}
                isSelected={selectedTransportSubtype === 'bus'}
                onPress={() => chooseTransportSubtype('bus')}
              />
              <TransportButton
                label="Métro ou gare"
                Icon={TrainFront}
                isSelected={selectedTransportSubtype === 'metro_rail'}
                onPress={() => chooseTransportSubtype('metro_rail')}
              />
            </View>
          </View>
        )}

        {isLoading && (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.orange} />
            <Text style={styles.loadingText}>Chargement des catégories…</Text>
          </View>
        )}

        {loadingError !== '' && <ErrorMessage message={loadingError} />}

        {!isLoading && !loadingError && effectiveSubtype !== '' && categories.length === 0 && (
          <Text style={styles.infoMessage}>Aucune catégorie disponible pour cette zone.</Text>
        )}

        {categories.length > 0 && (
          <View style={styles.grid} accessibilityRole="radiogroup">
            {categories.map((category) => {
              const isSelected = category.code === selectedCategoryCode
              const CategoryIcon = getCategoryIcon(category.code)

              return (
                <Pressable
                  key={category.code}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={`${category.name}. ${category.description}`}
                  onPress={() => setSelectedCategoryCode(category.code)}
                  style={[styles.tile, isSelected && styles.tileSelected]}
                >
                  <View style={[styles.tileIcon, isSelected && styles.tileIconSelected]}>
                    <CategoryIcon size={22} color={colors.navy} />
                  </View>

                  <View style={styles.tileText}>
                    <Text style={styles.tileName}>{category.name}</Text>
                    <Text style={styles.tileDescription} numberOfLines={3}>
                      {category.description}
                    </Text>
                  </View>

                  {isSelected && (
                    <View style={styles.checkBadge}>
                      <Check size={14} color={colors.white} strokeWidth={3} />
                    </View>
                  )}
                </Pressable>
              )
            })}
          </View>
        )}
      </ScrollView>

      {/* Bouton fixé en bas de l'écran */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable
          accessibilityRole="button"
          disabled={!selectedCategory}
          onPress={saveCategory}
          style={[styles.continueButton, !selectedCategory && styles.continueButtonDisabled]}
        >
          <Text style={styles.continueButtonText}>Continuer</Text>
          <ArrowRight size={20} color={colors.white} />
        </Pressable>
      </View>
    </View>
  )
}

type TransportButtonProps = {
  label: string
  Icon: LucideIcon
  isSelected: boolean
  onPress: () => void
}

function TransportButton({ label, Icon, isSelected, onPress }: TransportButtonProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[styles.transportButton, isSelected && styles.tileSelected]}
    >
      <View style={[styles.tileIcon, isSelected && styles.tileIconSelected]}>
        <Icon size={22} color={colors.navy} />
      </View>
      <Text style={styles.tileName}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ui.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 6,
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: ui.line,
    backgroundColor: colors.white,
  },
  progress: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  progressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: ui.line,
  },
  progressSegmentDone: {
    backgroundColor: colors.orange,
  },
  stepText: {
    color: ui.muted,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
  content: {
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
  },
  intro: {
    gap: 10,
  },
  title: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 30,
    lineHeight: 38,
  },
  contextChip: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: ui.line,
    backgroundColor: colors.white,
  },
  contextChipText: {
    flexShrink: 1,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
  sectionTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16,
  },
  transportSection: {
    gap: 10,
  },
  transportOptions: {
    flexDirection: 'row',
    gap: 10,
  },
  transportButton: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  loading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  loadingText: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
  },
  infoMessage: {
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.white,
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    textAlign: 'center',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  tile: {
    width: '48.5%',
    minHeight: 124,
    gap: 10,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  tileSelected: {
    borderColor: colors.orange,
    backgroundColor: ui.selectedBackground,
  },
  tileIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: ui.neutralIcon,
  },
  tileIconSelected: {
    backgroundColor: colors.orange,
  },
  tileText: {
    gap: 2,
  },
  tileName: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  tileDescription: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 12.5,
    lineHeight: 17,
  },
  checkBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: colors.navy,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: ui.background,
    borderTopWidth: 1,
    borderTopColor: ui.line,
  },
  continueButton: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 18,
    backgroundColor: colors.navy,
  },
  continueButtonDisabled: {
    opacity: 0.4,
  },
  continueButtonText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
})
