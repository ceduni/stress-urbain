// Nouveau signalement, sur une seule page.
// La carte reste toujours visible, et le panneau du bas change à chaque étape.
//   Lieu       chercher une adresse, utiliser sa position ou toucher la carte
//   Zone       confirmer la zone détectée autour du point (école, parc...)
//   Problème   la carte montre déjà les problèmes signalés tout près. On peut
//              toucher une bulle pour la rejoindre ("moi aussi"), ou choisir une catégorie
//   Proches    si le même problème a déjà été signalé tout près, la personne peut
//              le rejoindre ("moi aussi") au lieu d'en créer un nouveau
// À chaque étape, la carte ne garde que les signalements utiles. Ensuite on passe
// au formulaire (ressenti.tsx), complet pour un nouveau signalement, réduit pour un "moi aussi".

import * as Location from 'expo-location'
import { router } from 'expo-router'
import {
  Baby,
  Bike,
  Building2,
  Bus,
  Check,
  ChevronRight,
  Clock,
  HeartHandshake,
  Home,
  Hospital,
  LocateFixed,
  MapPin,
  Plus,
  School,
  Search,
  TrainFront,
  Trees,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import MapView, { Circle, Marker, type Region } from 'react-native-maps'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { getCategoryIcon } from '@/components/categoryIcons'
import { ErrorMessage } from '@/components/ErrorMessage'
import { MascotCompanion } from '@/components/mascot/MascotCompanion'
import { mascotLines, pick, type MascotLine } from '@/components/mascot/mascotMessages'
import { ReportBubble } from '@/components/ReportBubble'
import { StressFace } from '@/components/StressFace'
import { searchAddresses, type AddressSuggestion } from '@/services/addressApi'
import { ApiError } from '@/services/authApi'
import {
  defaultMapFilters,
  formatRelativeDate,
  getMapReports,
  getNearbyGroups,
  photoUri,
  type MapReport,
  type NearbyGroup,
} from '@/services/reportApi'
import {
  updateReportDraft,
  type ChosenContext,
  type SelectedLocation,
} from '@/services/reportDraft'
import {
  detectZones,
  getZoneCategories,
  type ContextSubtype,
  type ProblemCategory,
  type ZoneContext,
  type ZoneDetectionResponse,
} from '@/services/zoneApi'
import { colors, fonts } from '@/theme'

type Step = 'place' | 'zone' | 'category' | 'similar'

// Vue de départ, toute l'île de Montréal
const montrealRegion: Region = {
  latitude: 45.555,
  longitude: -73.715,
  latitudeDelta: 0.3,
  longitudeDelta: 0.42,
}

// Niveau de zoom quand un point est choisi (quelques rues autour)
const closeZoom = {
  latitudeDelta: 0.004,
  longitudeDelta: 0.004,
}

// Distance en mètres pour dire qu'un signalement est "au même endroit"
const nearbyRadiusMeters = 50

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
  return contextSubtype === 'metro_rail' ? TrainFront : (zoneIcons[zoneCode] ?? MapPin)
}

// Nom affiché d'une zone détectée (bus ou métro pour les stations)
function contextTitle(context: ZoneContext) {
  if (context.contextSubtype === 'bus') {
    return 'Arrêt ou station d’autobus'
  }
  if (context.contextSubtype === 'metro_rail') {
    return 'Métro ou gare'
  }
  return context.zoneName
}

// Vrai si la requête a été annulée exprès (par exemple parce qu'on tape encore)
function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError'
}

// Une erreur 401 veut dire que la session a expiré, on renvoie vers la connexion
function handleSessionError(error: unknown) {
  if (error instanceof ApiError && error.status === 401) {
    router.replace('/connexion')
    return true
  }
  return false
}

export default function ReportPlaceScreen() {
  const insets = useSafeAreaInsets()
  const mapReference = useRef<MapView>(null)
  const regionTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [step, setStep] = useState<Step>('place')

  // Position de la carte, gardée dans l'état pour qu'elle ne revienne pas
  // au point de départ quand l'écran se met à jour (même problème que l'onglet Carte)
  const [mapRegion, setMapRegion] = useState<Region>(montrealRegion)
  const [isMapReady, setIsMapReady] = useState(false)
  const [areaReports, setAreaReports] = useState<MapReport[]>([])

  // Étape Lieu
  const [location, setLocation] = useState<SelectedLocation | null>(null)
  const [addressQuery, setAddressQuery] = useState('')
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([])
  const [selectedAddress, setSelectedAddress] = useState<AddressSuggestion | null>(null)
  const [isSearchingAddresses, setIsSearchingAddresses] = useState(false)
  const [addressSearchError, setAddressSearchError] = useState('')
  const [isLocating, setIsLocating] = useState(false)
  const [locationError, setLocationError] = useState('')

  // Étape Zone
  const [detection, setDetection] = useState<ZoneDetectionResponse | null>(null)
  const [isDetecting, setIsDetecting] = useState(false)
  const [detectionError, setDetectionError] = useState('')
  const [showManualZones, setShowManualZones] = useState(false)
  const [chosenContext, setChosenContext] = useState<ChosenContext | null>(null)

  // Étape Problème
  const [transportSubtype, setTransportSubtype] = useState<ContextSubtype | ''>('')
  const [categories, setCategories] = useState<ProblemCategory[]>([])
  const [isLoadingCategories, setIsLoadingCategories] = useState(false)
  const [categoriesError, setCategoriesError] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<ProblemCategory | null>(null)

  // Tous les problèmes déjà signalés autour du point, toutes catégories
  const [placeGroups, setPlaceGroups] = useState<NearbyGroup[]>([])

  // Étape Proches
  const [nearbyGroups, setNearbyGroups] = useState<NearbyGroup[]>([])
  const [isLoadingNearby, setIsLoadingNearby] = useState(false)
  const [nearbyError, setNearbyError] = useState('')
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null)

  const detectedContexts: ZoneContext[] = detection
    ? [
        ...(detection.primaryContext ? [detection.primaryContext] : []),
        ...detection.secondaryContexts,
      ]
    : []

  // Une station choisie à la main ne dit pas si c'est un bus ou un métro, on le demande
  const needsTransportChoice =
    chosenContext?.zoneCode === 'transit_station' && chosenContext.contextSubtype === 'all'
  const effectiveSubtype: ContextSubtype | '' = needsTransportChoice
    ? transportSubtype
    : (chosenContext?.contextSubtype ?? '')

  // Les bulles touchables : tous les problèmes autour à l'étape Problème,
  // seulement ceux de la catégorie choisie à l'étape Proches
  const shownGroups = step === 'similar' ? nearbyGroups : placeGroups
  const selectedGroup = shownGroups.find((group) => group.id === selectedGroupId) ?? null

  /* ------------------------------------------------------------------------ */
  /*  Signalements autour, affichés sur la carte                              */
  /* ------------------------------------------------------------------------ */

  // Charge les signalements encore ouverts dans la partie visible de la carte
  const loadAreaReports = useCallback(async (region: Region) => {
    try {
      const result = await getMapReports(
        {
          minLatitude: region.latitude - region.latitudeDelta / 2,
          maxLatitude: region.latitude + region.latitudeDelta / 2,
          minLongitude: region.longitude - region.longitudeDelta / 2,
          maxLongitude: region.longitude + region.longitudeDelta / 2,
        },
        { ...defaultMapFilters, status: 'open' },
      )
      setAreaReports(result.reports)
    } catch (error) {
      handleSessionError(error)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (regionTimer.current) {
        clearTimeout(regionTimer.current)
      }
    }
  }, [])

  // Au début, tous les problèmes visibles sur la carte. Une fois le point choisi,
  // ce sont les groupes proches qui sont affichés (voir plus bas).
  const visibleAreaReports = areaReports

  /* ------------------------------------------------------------------------ */
  /*  Étape Lieu                                                              */
  /* ------------------------------------------------------------------------ */

  // Recherche d'adresse, 300 ms après la dernière lettre tapée
  useEffect(() => {
    const trimmedQuery = addressQuery.trim()

    if (selectedAddress && trimmedQuery === selectedAddress.label) {
      return
    }

    setAddressSuggestions([])
    setAddressSearchError('')

    if (trimmedQuery.length < 2) {
      setIsSearchingAddresses(false)
      return
    }

    const controller = new AbortController()

    const timer = setTimeout(async () => {
      setIsSearchingAddresses(true)

      try {
        const result = await searchAddresses(trimmedQuery, controller.signal)
        if (!controller.signal.aborted) {
          setAddressSuggestions(result.suggestions)
          if (result.suggestions.length === 0) {
            setAddressSearchError('Aucune adresse trouvée.')
          }
        }
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error) || handleSessionError(error)) {
          return
        }
        setAddressSearchError('Impossible de rechercher les adresses.')
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingAddresses(false)
        }
      }
    }, 300)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [addressQuery, selectedAddress])

  // Un nouveau point remet à zéro tout ce qui vient après, puis on détecte les zones
  async function chooseLocation(newLocation: SelectedLocation) {
    setLocation(newLocation)
    setLocationError('')
    setDetection(null)
    setDetectionError('')
    setChosenContext(null)
    setShowManualZones(false)
    setTransportSubtype('')
    setSelectedCategory(null)
    setNearbyGroups([])
    setPlaceGroups([])
    setSelectedGroupId(null)
    setStep('zone')

    // En même temps que les zones, on charge les problèmes déjà signalés autour
    void loadPlaceGroups(newLocation)

    mapReference.current?.animateToRegion(
      { latitude: newLocation.latitude, longitude: newLocation.longitude, ...closeZoom },
      700,
    )

    setIsDetecting(true)

    try {
      const result = await detectZones({
        latitude: newLocation.latitude,
        longitude: newLocation.longitude,
        radiusM: 20,
      })
      setDetection(result)

      // Aucune zone autour : on montre directement la liste complète
      if (!result.primaryContext && result.secondaryContexts.length === 0) {
        setShowManualZones(true)
      }
    } catch (error) {
      if (handleSessionError(error)) {
        return
      }
      setDetectionError(
        error instanceof ApiError
          ? error.message
          : 'Impossible de détecter les zones autour de ce point.',
      )
      setShowManualZones(true)
    } finally {
      setIsDetecting(false)
    }
  }

  async function loadPlaceGroups(point: SelectedLocation) {
    try {
      const result = await getNearbyGroups(point, null)
      setPlaceGroups(result.groups)
    } catch (error) {
      // Sans ces bulles, on peut quand même signaler normalement
      handleSessionError(error)
    }
  }

  function choosePointOnMap(latitude: number, longitude: number) {
    setAddressQuery('')
    setSelectedAddress(null)
    void chooseLocation({ latitude, longitude, accuracy: null, source: 'manual', addressLabel: null })
  }

  function selectAddress(address: AddressSuggestion) {
    setSelectedAddress(address)
    setAddressQuery(address.label)
    setAddressSuggestions([])
    void chooseLocation({
      latitude: address.latitude,
      longitude: address.longitude,
      accuracy: null,
      source: 'address',
      addressLabel: address.label,
    })
  }

  // Bouton Utiliser ma position. On demande la permission, puis on lit le GPS.
  async function useCurrentLocation() {
    setLocationError('')
    setIsLocating(true)

    try {
      const permission = await Location.requestForegroundPermissionsAsync()

      if (permission.status !== 'granted') {
        setLocationError(
          'L’accès à votre position a été refusé. Recherchez une adresse ou touchez la carte.',
        )
        return
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      })

      setAddressQuery('')
      setSelectedAddress(null)
      void chooseLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        source: 'geolocation',
        addressLabel: null,
      })
    } catch {
      setLocationError(
        'Votre position est indisponible. Vérifiez que la localisation est activée, ou touchez la carte.',
      )
    } finally {
      setIsLocating(false)
    }
  }

  /* ------------------------------------------------------------------------ */
  /*  Étape Zone                                                              */
  /* ------------------------------------------------------------------------ */

  function chooseDetectedZone(context: ZoneContext) {
    chooseZone({
      zoneCode: context.zoneCode,
      zoneName: context.zoneName,
      contextSubtype: context.contextSubtype,
      selectionMethod: 'osm',
      distanceM: context.distanceM,
      featureName: context.featureName,
      osmElementType: context.osm.elementType,
      osmId: context.osm.id,
    })
  }

  function chooseManualZone(zone: (typeof manualZones)[number]) {
    chooseZone({
      zoneCode: zone.zoneCode,
      zoneName: zone.zoneName,
      contextSubtype: 'all',
      selectionMethod: 'manual',
      distanceM: null,
      featureName: null,
      osmElementType: null,
      osmId: null,
    })
  }

  function chooseZone(context: ChosenContext) {
    setChosenContext(context)
    setTransportSubtype('')
    setSelectedCategory(null)
    setNearbyGroups([])
    setSelectedGroupId(null)
    setStep('category')
  }

  /* ------------------------------------------------------------------------ */
  /*  Étape Problème                                                          */
  /* ------------------------------------------------------------------------ */

  // Charge les catégories de la zone (après le choix bus ou métro si besoin)
  useEffect(() => {
    if (!chosenContext || !effectiveSubtype) {
      setCategories([])
      return
    }

    const controller = new AbortController()
    const zoneCode = chosenContext.zoneCode
    const subtype: ContextSubtype = effectiveSubtype

    async function loadCategories() {
      setIsLoadingCategories(true)
      setCategoriesError('')

      try {
        const result = await getZoneCategories(zoneCode, subtype, controller.signal)
        if (!controller.signal.aborted) {
          setCategories(result.categories)
        }
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error) || handleSessionError(error)) {
          return
        }
        setCategoriesError('Impossible de charger les problèmes de cette zone.')
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingCategories(false)
        }
      }
    }

    void loadCategories()
    return () => controller.abort()
  }, [chosenContext, effectiveSubtype])

  // Catégorie choisie : on cherche le même problème tout près.
  // S'il n'y en a pas, on passe directement au formulaire.
  async function chooseCategory(category: ProblemCategory) {
    if (!location) {
      return
    }

    setSelectedCategory(category)
    setSelectedGroupId(null)
    setNearbyError('')
    setIsLoadingNearby(true)

    try {
      const result = await getNearbyGroups(location, category.code)
      setNearbyGroups(result.groups)

      if (result.groups.length === 0) {
        goToForm(category, null)
        return
      }

      setStep('similar')
    } catch (error) {
      if (handleSessionError(error)) {
        return
      }
      // Si la recherche échoue, on laisse quand même faire un nouveau signalement
      setNearbyError('Impossible de vérifier les signalements proches.')
      setNearbyGroups([])
      setStep('similar')
    } finally {
      setIsLoadingNearby(false)
    }
  }

  /* ------------------------------------------------------------------------ */
  /*  Vers le formulaire                                                      */
  /* ------------------------------------------------------------------------ */

  // Catégorie d'un groupe touché sur la carte. On reprend celle de la liste de la
  // zone si elle y est, sinon on la reconstruit à partir du groupe.
  function categoryOfGroup(group: NearbyGroup): ProblemCategory {
    return (
      categories.find((category) => category.code === group.categoryCode) ?? {
        code: group.categoryCode,
        name: group.categoryName,
        description: '',
        displayOrder: 0,
      }
    )
  }

  // On range les choix dans le brouillon, puis on ouvre le formulaire.
  // joinedGroup vide = nouveau signalement, rempli = "moi aussi".
  function goToForm(category: ProblemCategory, joinedGroup: NearbyGroup | null) {
    if (!location || !chosenContext || !effectiveSubtype) {
      return
    }

    updateReportDraft({
      location,
      detection,
      detectedContexts,
      selectedContext: { ...chosenContext, contextSubtype: effectiveSubtype },
      selectedCategory: category,
      joinedGroup,
    })

    router.push('/signalement/ressenti')
  }

  // Les pastilles du haut permettent de revenir à une étape déjà faite
  function goBackTo(target: Step) {
    if (target === 'place') {
      setStep('place')
    } else if (target === 'zone' && location) {
      setStep('zone')
    } else if (target === 'category' && chosenContext) {
      setSelectedGroupId(null)
      setStep('category')
    }
  }

  /* ------------------------------------------------------------------------ */
  /*  Affichage                                                               */
  /* ------------------------------------------------------------------------ */

  // Ce que dit Noisette, l'écureuil, selon l'étape
  const firstGroupPeople = (selectedGroup ?? nearbyGroups[0])?.peopleCount ?? 0
  const placeCount = placeGroups.length
  const selectedPeople = selectedGroup?.peopleCount ?? 0
  const mascotLine = useMemo<MascotLine>(() => {
    if (step === 'zone') {
      return { mood: 'curious', text: pick(mascotLines.zone) }
    }
    if (step === 'category' && selectedPeople > 0) {
      return { mood: 'happy', text: pick(mascotLines.similar(selectedPeople)) }
    }
    if (step === 'category' && placeCount > 0) {
      return { mood: 'happy', text: pick(mascotLines.placeGroups(placeCount)) }
    }
    if (step === 'category') {
      const zoneLines = chosenContext ? mascotLines.zoneByCode[chosenContext.zoneCode] : undefined
      return { mood: 'curious', text: pick(zoneLines ?? mascotLines.category) }
    }
    if (step === 'similar' && firstGroupPeople > 0) {
      return { mood: 'happy', text: pick(mascotLines.similar(firstGroupPeople)) }
    }
    return { mood: 'happy', text: pick(mascotLines.place) }
  }, [step, chosenContext, firstGroupPeople, placeCount, selectedPeople])

  const canMovePin = step === 'place' || step === 'zone'
  const showRadius = location !== null && step !== 'place'
  const placeLabel =
    location?.addressLabel ??
    (location?.source === 'geolocation' ? 'Votre position' : 'Point choisi sur la carte')

  return (
    <View style={styles.screen}>
      {/* Carte plein écran */}
      <MapView
        ref={mapReference}
        style={StyleSheet.absoluteFill}
        initialRegion={montrealRegion}
        region={isMapReady ? mapRegion : undefined}
        onMapReady={() => {
          setIsMapReady(true)
          void loadAreaReports(montrealRegion)
        }}
        showsUserLocation={location?.source === 'geolocation'}
        toolbarEnabled={false}
        scrollEnabled
        zoomEnabled
        onPress={(event) => {
          if (event.nativeEvent.action === 'marker-press') {
            return
          }
          if (canMovePin) {
            const { latitude, longitude } = event.nativeEvent.coordinate
            choosePointOnMap(latitude, longitude)
          } else {
            setSelectedGroupId(null)
          }
        }}
        onRegionChangeComplete={(region) => {
          setMapRegion(region)
          if (regionTimer.current) {
            clearTimeout(regionTimer.current)
          }
          regionTimer.current = setTimeout(() => void loadAreaReports(region), 400)
        }}
      >
        {/* Cercle de 50 m : la zone où l'on cherche le même problème */}
        {showRadius && location && (
          <Circle
            center={{ latitude: location.latitude, longitude: location.longitude }}
            radius={nearbyRadiusMeters}
            strokeColor="rgba(14, 27, 60, 0.35)"
            fillColor="rgba(255, 173, 20, 0.10)"
            strokeWidth={1.5}
          />
        )}

        {/* Signalements autour, puis seulement les groupes proches à la dernière étape */}
        {step === 'place'
          ? visibleAreaReports.map((report) => (
              <ReportBubble
                key={`report-${report.id}`}
                latitude={report.latitude}
                longitude={report.longitude}
                categoryCode={report.categoryCode}
                isMine={report.isMine}
              />
            ))
          : // Dès que le point est choisi : les problèmes à moins de 50 m, groupés.
            // On peut les toucher à partir de l'étape Problème.
            shownGroups.map((group) => (
              <ReportBubble
                key={`group-${group.id}`}
                latitude={group.latitude}
                longitude={group.longitude}
                categoryCode={group.categoryCode}
                isMine={group.isMine}
                isSelected={group.id === selectedGroupId}
                count={group.peopleCount}
                onPress={
                  step === 'zone' ? undefined : () => setSelectedGroupId(group.id)
                }
              />
            ))}

        {/* Le point choisi, qu'on peut déplacer tant que la zone n'est pas choisie */}
        {location && (
          <Marker
            coordinate={{ latitude: location.latitude, longitude: location.longitude }}
            draggable={canMovePin}
            anchor={{ x: 0.5, y: 1 }}
            onDragEnd={(event) => {
              const { latitude, longitude } = event.nativeEvent.coordinate
              choosePointOnMap(latitude, longitude)
            }}
          >
            <View style={styles.pin}>
              <View style={styles.pinDot} />
            </View>
          </Marker>
        )}
      </MapView>

      {/* Barre du haut, par-dessus la carte */}
      <View style={[styles.topBar, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fermer le signalement"
          hitSlop={6}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/accueil'))}
          style={styles.roundButton}
        >
          <X size={22} color={colors.navy} />
        </Pressable>

        <View style={styles.topChip}>
          <Text style={styles.topChipText}>Nouveau signalement</Text>
        </View>

        <View style={styles.roundButtonSpacer} />
      </View>

      {/* Noisette, en haut à droite, par-dessus la carte */}
      <View style={[styles.mascot, { top: insets.top + 58 }]} pointerEvents="box-none">
        <MascotCompanion line={mascotLine} size={76} autoHideMs={7000} />
      </View>

      {/* Panneau du bas, qui change à chaque étape */}
      <KeyboardAvoidingView
        style={styles.sheetWrapper}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        pointerEvents="box-none"
      >
        {step === 'place' && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Utiliser ma position"
            disabled={isLocating}
            onPress={() => void useCurrentLocation()}
            style={styles.locateButton}
          >
            {isLocating ? (
              <ActivityIndicator color={colors.navy} />
            ) : (
              <LocateFixed size={24} color={colors.navy} />
            )}
          </Pressable>
        )}

        <View style={styles.sheet}>
          <View style={styles.handle} />

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[
              styles.sheetContent,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}
          >
            <StepChips step={step} onPress={goBackTo} />

            {/* ---------- Lieu ---------- */}
            {step === 'place' && (
              <>
                <Text style={styles.title}>Où est le problème ?</Text>

                <View>
                  <View style={styles.searchInput}>
                    <Search size={20} color={ui.orangeIcon} />
                    <TextInput
                      value={addressQuery}
                      onChangeText={(text) => {
                        setAddressQuery(text)
                        setSelectedAddress(null)
                      }}
                      placeholder="Adresse ou lieu (ex. CEPSUM)"
                      placeholderTextColor={ui.placeholder}
                      accessibilityLabel="Rechercher une adresse"
                      autoCorrect={false}
                      autoComplete="off"
                      returnKeyType="search"
                      clearButtonMode="while-editing"
                      style={styles.searchTextInput}
                    />
                    {isSearchingAddresses && <ActivityIndicator color={ui.orangeIcon} />}
                  </View>

                  {addressSuggestions.length > 0 && (
                    <View style={styles.suggestions} accessibilityRole="list">
                      {addressSuggestions.map((address) => (
                        <Pressable
                          key={address.id}
                          accessibilityRole="button"
                          onPress={() => selectAddress(address)}
                          style={({ pressed }) => [
                            styles.suggestion,
                            pressed && styles.suggestionPressed,
                          ]}
                        >
                          {address.kind === 'place' ? (
                            <Building2 size={18} color={ui.orangeIcon} />
                          ) : (
                            <MapPin size={18} color={ui.orangeIcon} />
                          )}
                          <View style={styles.suggestionTexts}>
                            <Text style={styles.suggestionText}>{address.label}</Text>
                            {address.detail && (
                              <Text style={styles.suggestionDetail}>{address.detail}</Text>
                            )}
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  )}

                  {addressSearchError !== '' && (
                    <Text style={styles.smallMessage}>{addressSearchError}</Text>
                  )}
                </View>

                <Pressable
                  accessibilityRole="button"
                  disabled={isLocating}
                  onPress={() => void useCurrentLocation()}
                  style={styles.secondaryButton}
                >
                  <LocateFixed size={20} color={colors.navy} />
                  <Text style={styles.secondaryButtonText}>Utiliser ma position</Text>
                </Pressable>

                {locationError !== '' && <ErrorMessage message={locationError} />}

                <Text style={styles.hint}>Vous pouvez aussi toucher la carte pour placer le point.</Text>
              </>
            )}

            {/* ---------- Zone ---------- */}
            {step === 'zone' && (
              <>
                <PlaceLine label={placeLabel} onEdit={() => setStep('place')} />
                <Text style={styles.title}>Vous êtes près de quel lieu ?</Text>

                {isDetecting && (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={ui.orangeIcon} />
                    <Text style={styles.smallMessage}>Recherche des lieux autour…</Text>
                  </View>
                )}

                {detectionError !== '' && <ErrorMessage message={detectionError} />}

                {!isDetecting &&
                  detectedContexts.map((context) => (
                    <ChoiceCard
                      key={`${context.zoneCode}:${context.osm.elementType}:${context.osm.id}`}
                      Icon={zoneIcon(context.zoneCode, context.contextSubtype)}
                      title={contextTitle(context)}
                      details={[
                        ...(context.featureName ? [context.featureName] : []),
                        `à ${Math.round(context.distanceM)} m`,
                      ].join(', ')}
                      highlight={context.isPrimary}
                      onPress={() => chooseDetectedZone(context)}
                    />
                  ))}

                {!isDetecting && detectedContexts.length > 0 && !showManualZones && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowManualZones(true)}
                    style={styles.linkButton}
                  >
                    <Text style={styles.linkButtonText}>Une autre zone ?</Text>
                  </Pressable>
                )}

                {!isDetecting && showManualZones && (
                  <View style={styles.chipList}>
                    {detectedContexts.length === 0 && (
                      <Text style={styles.smallMessage}>
                        Aucun lieu reconnu à moins de 20 m. Choisissez la zone qui correspond.
                      </Text>
                    )}
                    {manualZones.map((zone) => (
                      <Pressable
                        key={zone.zoneCode}
                        accessibilityRole="button"
                        onPress={() => chooseManualZone(zone)}
                        style={styles.zoneChip}
                      >
                        <Text style={styles.zoneChipText}>{zone.zoneName}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </>
            )}

            {/* ---------- Problème ---------- */}
            {step === 'category' && chosenContext && selectedGroup && (
              <>
                <PlaceLine
                  label={`${placeLabel}, ${chosenContext.zoneName}`}
                  onEdit={() => setStep('zone')}
                />
                <GroupSummary
                  group={selectedGroup}
                  onJoin={() => goToForm(categoryOfGroup(selectedGroup), selectedGroup)}
                  onDecline={() => setSelectedGroupId(null)}
                />
              </>
            )}

            {step === 'category' && chosenContext && !selectedGroup && (
              <>
                <PlaceLine
                  label={`${placeLabel}, ${chosenContext.zoneName}`}
                  onEdit={() => setStep('zone')}
                />

                {placeGroups.length > 0 && (
                  <View style={styles.aroundNotice}>
                    <Users size={16} color={ui.accentText} />
                    <Text style={styles.aroundNoticeText}>
                      {placeGroups.length > 1
                        ? `${placeGroups.length} problèmes déjà signalés ici.`
                        : 'Un problème déjà signalé ici.'}{' '}
                      Touchez une bulle sur la carte pour le voir.
                    </Text>
                  </View>
                )}

                <Text style={styles.title}>Qu’est-ce qui vous a dérangé ?</Text>

                {needsTransportChoice && (
                  <View style={styles.chipList}>
                    {(
                      [
                        { value: 'bus', label: 'Autobus', Icon: Bus },
                        { value: 'metro_rail', label: 'Métro ou train', Icon: TrainFront },
                      ] as const
                    ).map(({ value, label, Icon }) => (
                      <Pressable
                        key={value}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: transportSubtype === value }}
                        onPress={() => setTransportSubtype(value)}
                        style={[styles.zoneChip, transportSubtype === value && styles.zoneChipOn]}
                      >
                        <Icon
                          size={16}
                          color={transportSubtype === value ? colors.white : colors.navy}
                        />
                        <Text
                          style={[
                            styles.zoneChipText,
                            transportSubtype === value && styles.zoneChipTextOn,
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}

                {(isLoadingCategories || isLoadingNearby) && (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={ui.orangeIcon} />
                    <Text style={styles.smallMessage}>
                      {isLoadingNearby ? 'Recherche du même problème autour…' : 'Chargement…'}
                    </Text>
                  </View>
                )}

                {categoriesError !== '' && <ErrorMessage message={categoriesError} />}

                <View style={styles.grid}>
                  {categories.map((category) => {
                    const Icon = getCategoryIcon(category.code)
                    const isSelected = selectedCategory?.code === category.code

                    return (
                      <Pressable
                        key={category.code}
                        accessibilityRole="button"
                        disabled={isLoadingNearby}
                        onPress={() => void chooseCategory(category)}
                        style={[styles.categoryTile, isSelected && styles.categoryTileOn]}
                      >
                        <View style={[styles.categoryIcon, isSelected && styles.categoryIconOn]}>
                          <Icon size={20} color={isSelected ? ui.orangeIcon : colors.navy} />
                        </View>
                        <Text style={styles.categoryText}>{category.name}</Text>
                      </Pressable>
                    )
                  })}
                </View>
              </>
            )}

            {/* ---------- Signalements proches ---------- */}
            {step === 'similar' && selectedCategory && (
              <>
                <PlaceLine
                  label={`${placeLabel}, ${selectedCategory.name}`}
                  onEdit={() => goBackTo('category')}
                />

                {nearbyError !== '' && <ErrorMessage message={nearbyError} />}

                {selectedGroup ? (
                  <GroupSummary
                    group={selectedGroup}
                    onJoin={() => goToForm(selectedCategory, selectedGroup)}
                    onDecline={() => setSelectedGroupId(null)}
                  />
                ) : (
                  <>
                    {nearbyGroups.length > 0 && (
                      <View style={styles.titleBlock}>
                        <Text style={styles.title}>Déjà signalé près de vous ?</Text>
                        <Text style={styles.subtitle}>
                          {nearbyGroups.length === 1
                            ? 'Ce problème a déjà été signalé à moins de 50 m.'
                            : `${nearbyGroups.length} signalements du même type à moins de 50 m.`}{' '}
                          Si c’est le même, touchez-le.
                        </Text>
                      </View>
                    )}

                    {nearbyGroups.map((group) => (
                      <GroupCard
                        key={group.id}
                        group={group}
                        onPress={() => setSelectedGroupId(group.id)}
                      />
                    ))}

                    <Pressable
                      accessibilityRole="button"
                      onPress={() => goToForm(selectedCategory, null)}
                      style={styles.primaryButton}
                    >
                      <Text style={styles.primaryButtonText}>
                        {nearbyGroups.length > 0
                          ? 'Non, c’est un autre problème'
                          : 'Continuer le signalement'}
                      </Text>
                      <ChevronRight size={20} color={colors.white} />
                    </Pressable>
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}

/* -------------------------------------------------------------------------- */
/*  Petits composants du panneau                                              */
/* -------------------------------------------------------------------------- */

const stepList: Array<{ step: Step; label: string }> = [
  { step: 'place', label: 'Lieu' },
  { step: 'zone', label: 'Zone' },
  { step: 'category', label: 'Problème' },
]

// Pastilles Lieu, Zone, Problème, Ressenti. Une étape faite est verte et cliquable.
function StepChips({ step, onPress }: { step: Step; onPress: (step: Step) => void }) {
  const currentIndex = step === 'similar' ? 2 : stepList.findIndex((item) => item.step === step)

  return (
    <View style={styles.steps} accessibilityRole="progressbar">
      {stepList.map((item, index) => {
        const isDone = index < currentIndex
        const isCurrent = index === currentIndex

        return (
          <Pressable
            key={item.step}
            accessibilityRole="button"
            accessibilityState={{ disabled: !isDone }}
            disabled={!isDone}
            onPress={() => onPress(item.step)}
            style={[styles.stepChip, isDone && styles.stepChipDone, isCurrent && styles.stepChipOn]}
          >
            {isDone && <Check size={12} color={ui.success} strokeWidth={3} />}
            <Text
              style={[
                styles.stepChipText,
                isDone && styles.stepChipTextDone,
                isCurrent && styles.stepChipTextOn,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        )
      })}

      <View style={styles.stepChip}>
        <Text style={styles.stepChipText}>Ressenti</Text>
      </View>
    </View>
  )
}

// Rappel du lieu choisi, avec un lien pour le modifier
function PlaceLine({ label, onEdit }: { label: string; onEdit: () => void }) {
  return (
    <View style={styles.placeLine}>
      <View style={styles.placeIcon}>
        <MapPin size={17} color={ui.orangeIcon} />
      </View>
      <Text style={styles.placeText} numberOfLines={2}>
        {label}
      </Text>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={onEdit}>
        <Text style={styles.linkButtonText}>Modifier</Text>
      </Pressable>
    </View>
  )
}

type ChoiceCardProps = {
  Icon: LucideIcon
  title: string
  details: string
  highlight?: boolean
  onPress: () => void
}

// Carte touchable pour une zone détectée
function ChoiceCard({ Icon, title, details, highlight = false, onPress }: ChoiceCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.choiceCard, highlight && styles.choiceCardHighlight]}
    >
      <View style={styles.choiceIcon}>
        <Icon size={22} color={colors.navy} />
      </View>
      <View style={styles.choiceText}>
        {highlight && <Text style={styles.closestBadge}>LE PLUS PROCHE</Text>}
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.choiceDetails}>{details}</Text>
      </View>
      <ChevronRight size={20} color={ui.muted} />
    </Pressable>
  )
}

// Un groupe proche dans la liste : nombre de personnes, distance, date
function GroupCard({ group, onPress }: { group: NearbyGroup; onPress: () => void }) {
  const Icon = getCategoryIcon(group.categoryCode)

  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.choiceCard}>
      <View style={[styles.groupIcon, group.isMine && styles.groupIconMine]}>
        <Icon size={20} color={colors.white} />
        {group.peopleCount > 1 && (
          <View style={styles.groupBadge}>
            <Text style={styles.groupBadgeText}>{group.peopleCount}</Text>
          </View>
        )}
      </View>
      <View style={styles.choiceText}>
        <Text style={styles.choiceTitle}>
          {group.categoryName},{' '}
          {group.peopleCount > 1 ? `${group.peopleCount} personnes` : '1 personne'}
        </Text>
        <Text style={styles.choiceDetails}>
          À {group.distanceMeters} m, {formatRelativeDate(group.lastReportedAt)}
        </Text>
      </View>
      <ChevronRight size={20} color={ui.muted} />
    </Pressable>
  )
}

// Résumé d'un groupe, sans jamais dire qui a signalé, puis le choix "moi aussi"
function GroupSummary({
  group,
  onJoin,
  onDecline,
}: {
  group: NearbyGroup
  onJoin: () => void
  onDecline: () => void
}) {
  const Icon = getCategoryIcon(group.categoryCode)
  const roundedStress = Math.min(5, Math.max(1, Math.round(group.averageStress)))
  const averageText = group.averageStress.toLocaleString('fr-CA', { maximumFractionDigits: 1 })

  return (
    <View style={styles.summary}>
      <View style={styles.summaryHeader}>
        <View style={styles.summaryIcon}>
          <Icon size={22} color={colors.white} />
        </View>
        <View style={styles.choiceText}>
          <Text style={styles.summaryTitle}>{group.categoryName}</Text>
          <View style={styles.inlineRow}>
            <Users size={14} color={ui.muted} />
            <Text style={styles.choiceDetails}>
              {group.peopleCount > 1
                ? `${group.peopleCount} personnes ont signalé ce problème`
                : '1 personne a signalé ce problème'}
              , à {group.distanceMeters} m
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.summaryCard}>
        <View style={styles.inlineRow}>
          <StressFace level={roundedStress} size={30} />
          <Text style={styles.summaryStress}>Stress moyen, {averageText} sur 5</Text>
        </View>

        <View style={styles.chipList}>
          {group.mainProblem && (
            <View style={styles.infoChipAccent}>
              <Text style={styles.infoChipAccentText}>
                Le plus cité, {group.mainProblem.label.toLowerCase()}
              </Text>
            </View>
          )}
          {group.stressNature && (
            <View style={styles.infoChip}>
              <Text style={styles.infoChipText}>{group.stressNature.label}</Text>
            </View>
          )}
          <View style={styles.infoChip}>
            <Clock size={13} color={colors.navy} />
            <Text style={styles.infoChipText}>
              Dernier signalement {formatRelativeDate(group.lastReportedAt)}
            </Text>
          </View>
        </View>
      </View>

      {group.photoUrl && (
        <Image
          source={{ uri: photoUri(group.photoUrl) }}
          style={styles.summaryPhoto}
          accessibilityLabel="Photo la plus récente de ce problème"
        />
      )}

      {group.isMine ? (
        <>
          <Text style={styles.smallMessage}>
            Vous avez déjà signalé ce problème. Vous pouvez le suivre dans Mes signalements.
          </Text>
          <Pressable accessibilityRole="button" onPress={onDecline} style={styles.outlineButton}>
            <Text style={styles.outlineButtonText}>Retour</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.summaryQuestion}>Vous avez vécu le même problème ?</Text>
          <View style={styles.buttonRow}>
            <Pressable
              accessibilityRole="button"
              onPress={onDecline}
              style={[styles.outlineButton, styles.flexOne]}
            >
              <Text style={styles.outlineButtonText}>Non, autre chose</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onJoin}
              style={[styles.joinButton, styles.flexOne]}
            >
              <Plus size={18} color={colors.navy} strokeWidth={2.8} />
              <Text style={styles.joinButtonText}>Oui, moi aussi</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  )
}

/* -------------------------------------------------------------------------- */
/*  Styles                                                                    */
/* -------------------------------------------------------------------------- */

const ui = {
  background: '#F7F4EE',
  line: '#E4DED1',
  neutralIcon: '#F2EEE5',
  selectedBackground: '#FFF7E6',
  muted: '#6B7186',
  accentText: '#C77A00',
  orangeIcon: '#E08A00',
  placeholder: '#8A8FA3',
  success: '#1F7A4D',
  successBackground: '#E3F1E6',
}

const floatingShadow = {
  shadowColor: '#0E1A3D',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 5,
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#EDE9E0',
  },
  flexOne: {
    flex: 1,
  },

  mascot: {
    position: 'absolute',
    left: 16,
    right: 12,
    alignItems: 'flex-end',
  },

  // Barre du haut
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  roundButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: colors.white,
    ...floatingShadow,
  },
  roundButtonSpacer: {
    width: 44,
  },
  topChip: {
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 18,
    backgroundColor: colors.navy,
  },
  topChipText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },

  // Épingle du point choisi
  pin: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    borderWidth: 3,
    borderColor: colors.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
    borderBottomLeftRadius: 4,
    backgroundColor: colors.orange,
    transform: [{ rotate: '-45deg' }],
    ...floatingShadow,
  },
  pinDot: {
    width: 13,
    height: 13,
    borderRadius: 7,
    backgroundColor: colors.navy,
  },

  // Panneau du bas
  sheetWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '62%',
  },
  locateButton: {
    alignSelf: 'flex-end',
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 16,
    marginBottom: 12,
    borderRadius: 16,
    backgroundColor: colors.white,
    ...floatingShadow,
  },
  sheet: {
    flexShrink: 1,
    paddingTop: 10,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    backgroundColor: ui.background,
    shadowColor: '#0E1A3D',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 12,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    marginBottom: 6,
    borderRadius: 3,
    backgroundColor: '#DCD6C8',
  },
  sheetContent: {
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  title: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 24,
    lineHeight: 30,
  },
  titleBlock: {
    gap: 2,
  },
  subtitle: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 20,
  },
  hint: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  smallMessage: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  // Pastilles d'étapes
  steps: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  stepChip: {
    height: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    borderRadius: 14,
    backgroundColor: '#ECE7DC',
  },
  stepChipDone: {
    backgroundColor: ui.successBackground,
  },
  stepChipOn: {
    backgroundColor: colors.navy,
  },
  stepChipText: {
    color: ui.muted,
    fontFamily: fonts.dmBold,
    fontSize: 12,
  },
  stepChipTextDone: {
    color: ui.success,
  },
  stepChipTextOn: {
    color: colors.white,
  },

  // Recherche d'adresse
  searchInput: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  searchTextInput: {
    flex: 1,
    height: 52,
    color: colors.navy,
    fontFamily: fonts.dmRegular,
    fontSize: 16,
  },
  suggestions: {
    marginTop: 8,
    padding: 6,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  suggestion: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
  },
  suggestionPressed: {
    backgroundColor: ui.selectedBackground,
  },
  suggestionTexts: {
    flex: 1,
    gap: 1,
  },
  suggestionDetail: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 12.5,
    lineHeight: 17,
  },
  suggestionText: {
    color: colors.navy,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 19,
  },

  // Boutons
  secondaryButton: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  secondaryButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  primaryButton: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 18,
    backgroundColor: colors.navy,
  },
  primaryButtonText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 16,
  },
  outlineButton: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  outlineButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  joinButton: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 16,
    backgroundColor: colors.orange,
  },
  joinButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  linkButton: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  linkButtonText: {
    color: '#2F5DA8',
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },

  // Problèmes déjà signalés autour du point
  aroundNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: '#FFF3DC',
  },
  aroundNoticeText: {
    flex: 1,
    color: '#8A5200',
    fontFamily: fonts.dmBold,
    fontSize: 13.5,
    lineHeight: 18,
  },

  // Rappel du lieu
  placeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  placeIcon: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: '#FFF1D2',
  },
  placeText: {
    flex: 1,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 14,
    lineHeight: 19,
  },

  // Cartes de choix (zones, groupes)
  choiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  choiceCardHighlight: {
    borderWidth: 2,
    borderColor: colors.orange,
  },
  choiceIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: ui.neutralIcon,
  },
  choiceText: {
    flex: 1,
    gap: 2,
  },
  closestBadge: {
    color: ui.accentText,
    fontFamily: fonts.dmBold,
    fontSize: 11,
    letterSpacing: 0.6,
  },
  choiceTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  choiceDetails: {
    flexShrink: 1,
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  chipList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  zoneChip: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 19,
    backgroundColor: colors.white,
  },
  zoneChipOn: {
    borderColor: colors.navy,
    backgroundColor: colors.navy,
  },
  zoneChipText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
  zoneChipTextOn: {
    color: colors.white,
  },

  // Grille des catégories
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  categoryTile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderWidth: 1.5,
    borderColor: ui.line,
    borderRadius: 15,
    backgroundColor: colors.white,
  },
  categoryTileOn: {
    borderWidth: 2,
    borderColor: colors.orange,
  },
  categoryIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: ui.neutralIcon,
  },
  categoryIconOn: {
    backgroundColor: '#FFF3DC',
  },
  categoryText: {
    flex: 1,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13.5,
    lineHeight: 17,
  },

  // Groupes proches
  groupIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    backgroundColor: colors.navy,
  },
  groupIconMine: {
    backgroundColor: colors.orange,
  },
  groupBadge: {
    position: 'absolute',
    top: -5,
    right: -7,
    minWidth: 21,
    height: 21,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.orange,
  },
  groupBadgeText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 11,
  },

  // Résumé d'un groupe
  summary: {
    gap: 12,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: colors.navy,
  },
  summaryTitle: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 22,
    lineHeight: 28,
  },
  summaryCard: {
    gap: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: ui.line,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  summaryStress: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  infoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: ui.neutralIcon,
  },
  infoChipText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 12.5,
  },
  infoChipAccent: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: '#FFF3DC',
  },
  infoChipAccentText: {
    color: '#8A5200',
    fontFamily: fonts.dmBold,
    fontSize: 12.5,
  },
  summaryPhoto: {
    width: '100%',
    height: 120,
    borderRadius: 16,
    backgroundColor: ui.neutralIcon,
  },
  summaryQuestion: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
})
