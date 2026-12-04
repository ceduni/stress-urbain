// Étape 2 du signalement, confirmer ou corriger la zone détectée.
// On propose les zones trouvées autour du point, la plus proche en premier.
// Si aucune ne convient, la personne peut choisir une zone dans la liste complète.

import { router } from 'expo-router'
import {
  ArrowRight,
  ChevronLeft,
  Baby,
  Bike,
  Bus,
  Check,
  ChevronDown,
  ChevronUp,
  CircleHelp,
  HeartHandshake,
  Home,
  Hospital,
  MapPin,
  School,
  TrainFront,
  Trees,
  type LucideIcon,
} from 'lucide-react-native'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { LoadingState } from '@/components/LoadingState'
import { getReportDraft, updateReportDraft, type ChosenContext } from '@/services/reportDraft'
import type { ZoneContext } from '@/services/zoneApi'
import { colors, fonts } from '@/theme'

// Les 8 zones qu'on peut choisir à la main
const manualZones = [
  { zoneCode: 'school', zoneName: 'École' },
  { zoneCode: 'daycare', zoneName: 'Garderie' },
  { zoneCode: 'transit_station', zoneName: 'Station de transport' },
  { zoneCode: 'bike_path', zoneName: 'Piste cyclable' },
  { zoneCode: 'residential_street', zoneName: 'Rue résidentielle' },
  { zoneCode: 'health_facility', zoneName: 'Hôpital ou clinique' },
  { zoneCode: 'park', zoneName: 'Parc ou aire de jeux' },
  { zoneCode: 'senior_residence', zoneName: 'Résidence pour aînés ou CHSLD' },
] as const

// Icône affichée pour chaque type de zone (affichage seulement)
const zoneIcons: Record<string, LucideIcon> = {
  school: School,
  daycare: Baby,
  transit_station: Bus,
  bike_path: Bike,
  residential_street: Home,
  health_facility: Hospital,
  park: Trees,
  senior_residence: HeartHandshake,
}

function zoneIcon(zoneCode: string, contextSubtype?: string) {
  if (contextSubtype === 'metro_rail') {
    return TrainFront
  }
  return zoneIcons[zoneCode] ?? MapPin
}

// Texte affiché sous le nom de la zone (bus ou métro pour les stations)
function contextDetails(context: ZoneContext) {
  if (context.contextSubtype === 'bus') {
    return 'Arrêt ou station d’autobus'
  }

  if (context.contextSubtype === 'metro_rail') {
    return 'Métro ou gare'
  }

  return context.zoneName
}

// Identifiant unique d'une zone détectée, pour savoir laquelle est sélectionnée
function contextIdentifier(context: ZoneContext) {
  return [
    context.zoneCode,
    context.contextSubtype,
    context.osm.elementType,
    context.osm.id,
  ].join(':')
}

export default function ReportZoneScreen() {
  const insets = useSafeAreaInsets()
  const detection = useMemo(() => getReportDraft().detection, [])

  // Zone la plus proche en premier, puis les zones secondaires
  const contexts = useMemo(() => {
    if (!detection) {
      return []
    }

    return [
      ...(detection.primaryContext ? [detection.primaryContext] : []),
      ...detection.secondaryContexts,
    ]
  }, [detection])

  const [selectedContextId, setSelectedContextId] = useState(
    detection?.primaryContext ? contextIdentifier(detection.primaryContext) : '',
  )
  const [selectedManualZoneCode, setSelectedManualZoneCode] = useState('')
  const [showManualZones, setShowManualZones] = useState(contexts.length === 0)

  const selectedContext =
    contexts.find((context) => contextIdentifier(context) === selectedContextId) ?? null

  const selectedManualZone =
    manualZones.find((zone) => zone.zoneCode === selectedManualZoneCode) ?? null

  const hasSelection = selectedContext !== null || selectedManualZone !== null

  function selectDetectedContext(identifier: string) {
    setSelectedContextId(identifier)
    setSelectedManualZoneCode('')
  }

  function selectManualZone(zoneCode: string) {
    setSelectedManualZoneCode(zoneCode)
    setSelectedContextId('')
  }

  function toggleManualZones() {
    if (showManualZones) {
      setSelectedManualZoneCode('')
    }

    setShowManualZones(!showManualZones)
  }

  // Bouton Continuer. On garde la zone choisie dans le brouillon,
  // en notant si elle vient de la détection OSM ou d'un choix manuel.
  function saveSelectedContext() {
    let chosenContext: ChosenContext | null = null

    if (selectedContext) {
      chosenContext = {
        zoneCode: selectedContext.zoneCode,
        zoneName: selectedContext.zoneName,
        contextSubtype: selectedContext.contextSubtype,
        selectionMethod: 'osm',
        distanceM: selectedContext.distanceM,
        featureName: selectedContext.featureName,
        osmElementType: selectedContext.osm.elementType,
        osmId: selectedContext.osm.id,
      }
    } else if (selectedManualZone) {
      chosenContext = {
        zoneCode: selectedManualZone.zoneCode,
        zoneName: selectedManualZone.zoneName,
        contextSubtype: 'all',
        selectionMethod: 'manual',
        distanceM: null,
        featureName: null,
        osmElementType: null,
        osmId: null,
      }
    }

    if (!chosenContext) {
      return
    }

    updateReportDraft({
      selectedContext: chosenContext,
      detectedContexts: contexts,
      selectedCategory: null,
    })

    router.push('/signalement/categorie')
  }

  if (!detection) {
    return <LoadingState isError message="Aucune position n’a été analysée." />
  }

  return (
    <View style={stepStyles.screen}>
      <StepHeader step={2} backLabel="Retour à la localisation" onBack={() => router.back()} />

      <ScrollView contentContainerStyle={stepStyles.content} showsVerticalScrollIndicator={false}>
        <View style={stepStyles.intro}>
          <Text style={stepStyles.title}>Dans quel contexte êtes-vous ?</Text>
          <Text style={stepStyles.subtitle}>
            Lieux trouvés dans un rayon de 20 m, du plus proche au plus éloigné.
          </Text>
        </View>

        {contexts.length === 0 ? (
          <View style={styles.noZoneCard}>
            <View style={styles.noZoneIcon}>
              <MapPin size={22} color={ui.orangeIcon} />
            </View>
            <Text style={styles.noZoneTitle}>Aucun contexte détecté dans les 20 m</Text>
            <Text style={styles.noZoneText}>
              Choisissez manuellement le contexte qui correspond au lieu du problème.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.list} accessibilityRole="radiogroup">
              {contexts.map((context) => {
                const identifier = contextIdentifier(context)

                return (
                  <ZoneCard
                    key={identifier}
                    title={contextDetails(context)}
                    Icon={zoneIcon(context.zoneCode, context.contextSubtype)}
                    isSelected={identifier === selectedContextId}
                    isClosest={context.isPrimary}
                    details={[
                      ...(context.featureName ? [context.featureName] : []),
                      `${Math.round(context.distanceM)} m`,
                    ].join(' · ')}
                    onPress={() => selectDetectedContext(identifier)}
                  />
                )
              })}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showManualZones }}
              onPress={toggleManualZones}
              style={styles.manualToggle}
            >
              <CircleHelp size={20} color={ui.accentText} />

              <Text style={styles.manualToggleText}>
                {showManualZones ? 'Masquer les autres zones' : 'La bonne zone n’apparaît pas ?'}
              </Text>

              {showManualZones ? (
                <ChevronUp size={20} color={ui.accentText} />
              ) : (
                <ChevronDown size={20} color={ui.accentText} />
              )}
            </Pressable>
          </>
        )}

        {showManualZones && (
          <View style={styles.list}>
            <Text style={stepStyles.eyebrow}>Choisir une zone manuellement</Text>

            {manualZones.map((zone) => (
              <ZoneCard
                key={zone.zoneCode}
                title={zone.zoneName}
                Icon={zoneIcon(zone.zoneCode)}
                isSelected={zone.zoneCode === selectedManualZoneCode}
                details="Sélection manuelle"
                onPress={() => selectManualZone(zone.zoneCode)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Bouton fixé en bas de l'écran */}
      <View style={[stepStyles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <Pressable
          accessibilityRole="button"
          disabled={!hasSelection}
          onPress={saveSelectedContext}
          style={[stepStyles.primaryButton, !hasSelection && stepStyles.buttonDisabled]}
        >
          <Text style={stepStyles.primaryButtonText}>Continuer</Text>
          <ArrowRight size={20} color={colors.white} />
        </Pressable>
      </View>
    </View>
  )
}

type ZoneCardProps = {
  title: string
  details: string
  Icon: LucideIcon
  isSelected: boolean
  isClosest?: boolean
  onPress: () => void
}

// Carte sélectionnable pour une zone, détectée ou choisie manuellement
function ZoneCard({ title, details, Icon, isSelected, isClosest = false, onPress }: ZoneCardProps) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: isSelected }}
      onPress={onPress}
      style={[styles.zoneCard, isSelected && styles.zoneCardSelected]}
    >
      <View style={[styles.zoneIcon, isSelected && styles.zoneIconSelected]}>
        <Icon size={24} color={colors.navy} />
      </View>

      <View style={styles.zoneInformation}>
        {isClosest && <Text style={styles.closestBadge}>LE PLUS PROCHE</Text>}
        <Text style={styles.zoneTitle}>{title}</Text>
        <Text style={styles.zoneDetail}>{details}</Text>
      </View>

      {isSelected ? (
        <View style={styles.checkOn}>
          <Check size={16} color={colors.white} strokeWidth={3} />
        </View>
      ) : (
        <View style={styles.checkOff} />
      )}
    </Pressable>
  )
}

// Couleurs propres à la nouvelle version (à déplacer dans theme.ts si on garde ce style partout)
const ui = {
  background: '#F7F4EE',
  line: '#E4DED1',
  neutralIcon: '#F2EEE5',
  selectedBackground: '#FFF7E6',
  muted: '#6B7186',
  accentText: '#C77A00',
  orangeIcon: '#E08A00',
  eyebrow: '#8A7A55',
  placeholder: '#8A8FA3',
  success: '#1F9D6B',
  error: '#C2303F',
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  zoneCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  zoneCardSelected: {
    borderColor: colors.orange,
    backgroundColor: ui.selectedBackground,
  },
  zoneIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: ui.neutralIcon,
  },
  zoneIconSelected: {
    backgroundColor: colors.orange,
  },
  zoneInformation: {
    flex: 1,
    gap: 2,
  },
  closestBadge: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    marginBottom: 2,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 6,
    backgroundColor: colors.navy,
    color: colors.orange,
    fontFamily: fonts.dmBold,
    fontSize: 10.5,
    letterSpacing: 0.4,
  },
  zoneTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16,
  },
  zoneDetail: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 19,
  },
  checkOn: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.navy,
  },
  checkOff: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderColor: '#D6D0C2',
    borderRadius: 12,
  },
  noZoneCard: {
    alignItems: 'center',
    gap: 8,
    padding: 22,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#D6D0C2',
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  noZoneIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: '#FFF1D2',
  },
  noZoneTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
    textAlign: 'center',
  },
  noZoneText: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  manualToggle: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
  },
  manualToggleText: {
    flex: 1,
    color: ui.accentText,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
})

// ——— Styles et en-tête de la nouvelle version, gardés dans ce fichier ———


const stepStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: ui.background,
  },
  content: {
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
  },
  intro: {
    gap: 6,
  },
  title: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 30,
    lineHeight: 38,
  },
  subtitle: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 15,
    lineHeight: 21,
  },
  eyebrow: {
    color: ui.eyebrow,
    fontFamily: fonts.dmBold,
    fontSize: 13,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  card: {
    gap: 4,
    padding: 18,
    borderWidth: 2,
    borderColor: colors.white,
    borderRadius: 22,
    backgroundColor: colors.white,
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
  footer: {
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    backgroundColor: ui.background,
    borderTopWidth: 1,
    borderTopColor: ui.line,
  },
  primaryButton: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderRadius: 18,
    backgroundColor: colors.navy,
  },
  primaryButtonText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
})

type StepHeaderProps = {
  step: number
  total?: number
  backLabel: string
  onBack: () => void
}

function StepHeader({ step, total = 4, backLabel, onBack }: StepHeaderProps) {
  const insets = useSafeAreaInsets()

  return (
    <View style={[headerStyles.topBar, { paddingTop: insets.top + 8 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        hitSlop={6}
        onPress={onBack}
        style={headerStyles.backButton}
      >
        <ChevronLeft size={24} color={colors.navy} />
      </Pressable>

      <StepProgress step={step} total={total} />

      <Text style={headerStyles.stepText}>
        {step}/{total}
      </Text>
    </View>
  )
}

// Barre de progression seule (utilisée aussi dans le panneau de l'étape 1)
function StepProgress({ step, total = 4 }: { step: number; total?: number }) {
  return (
    <View
      style={headerStyles.progress}
      accessibilityRole="progressbar"
      accessibilityLabel={`Étape ${step} sur ${total}`}
    >
      {Array.from({ length: total }).map((_, index) => (
        <View key={index} style={[headerStyles.segment, index < step && headerStyles.segmentDone]} />
      ))}
    </View>
  )
}

const headerStyles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 20,
    paddingBottom: 6,
    backgroundColor: ui.background,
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
  segment: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: ui.line,
  },
  segmentDone: {
    backgroundColor: colors.orange,
  },
  stepText: {
    color: ui.muted,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
})
