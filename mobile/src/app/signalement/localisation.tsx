// Étape 1 du signalement, choisir le lieu du problème.
// Trois façons de choisir le point. Chercher une adresse, utiliser le GPS,
// ou toucher la carte. Ensuite, on demande au serveur les zones autour du point.
// Nouvelle version visuelle : carte plein écran + panneau en bas.

import * as Location from 'expo-location'
import { router } from 'expo-router'
import { CircleCheck, LocateFixed, MapPin, Navigation, Search, X } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import MapView, { Marker, type Region } from 'react-native-maps'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { ErrorMessage } from '@/components/ErrorMessage'
import { searchAddresses, type AddressSuggestion } from '@/services/addressApi'
import { ApiError } from '@/services/authApi'
import {
  getReportDraft,
  updateReportDraft,
  type SelectedLocation,
} from '@/services/reportDraft'
import { detectZones } from '@/services/zoneApi'
import { colors, fonts } from '@/theme'

// Vue de départ de la carte, centrée sur Montréal
const montrealRegion: Region = {
  latitude: 45.5019,
  longitude: -73.5674,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
}

// Niveau de zoom utilisé quand une position est choisie (environ une rue)
const closeZoom = {
  latitudeDelta: 0.003,
  longitudeDelta: 0.003,
}

// Vrai si la requête a été annulée exprès (par exemple parce qu'on tape encore)
function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError'
}

const floatingShadow = {
  shadowColor: '#0E1A3D',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.2,
  shadowRadius: 12,
  elevation: 5,
}

export default function ReportLocationScreen() {
  const insets = useSafeAreaInsets()
  const mapReference = useRef<MapView>(null)

  // Si l'utilisateur revient à cette étape, on reprend la position choisie
  const [location, setLocation] = useState<SelectedLocation | null>(
    () => getReportDraft().location,
  )

  const [addressQuery, setAddressQuery] = useState('')
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([])
  const [selectedAddress, setSelectedAddress] = useState<AddressSuggestion | null>(null)
  const [isSearchingAddresses, setIsSearchingAddresses] = useState(false)
  const [hasSearchedAddresses, setHasSearchedAddresses] = useState(false)
  const [addressSearchError, setAddressSearchError] = useState('')

  const [isLocating, setIsLocating] = useState(false)
  const [locationError, setLocationError] = useState('')

  const [isDetectingZones, setIsDetectingZones] = useState(false)
  const [detectionError, setDetectionError] = useState('')

  // Recherche d'adresse, 300 ms après la dernière lettre tapée
  useEffect(() => {
    const trimmedQuery = addressQuery.trim()

    if (selectedAddress && trimmedQuery === selectedAddress.label) {
      return
    }

    setAddressSuggestions([])
    setAddressSearchError('')
    setHasSearchedAddresses(false)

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
          setHasSearchedAddresses(true)
        }
      } catch (error) {
        if (controller.signal.aborted || isAbortError(error)) {
          return
        }

        if (error instanceof ApiError && error.status === 401) {
          router.replace('/connexion')
          return
        }

        setAddressSearchError('Impossible de rechercher les adresses.')
        setHasSearchedAddresses(true)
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

  // Recentre la carte quand la position change
  useEffect(() => {
    if (location) {
      mapReference.current?.animateToRegion(
        { latitude: location.latitude, longitude: location.longitude, ...closeZoom },
        800,
      )
    }
  }, [location])

  // Garde le nouveau point et efface les anciennes erreurs
  function updateLocation(newLocation: SelectedLocation) {
    setLocation(newLocation)
    setLocationError('')
    setDetectionError('')

    if (newLocation.source !== 'address') {
      setAddressQuery('')
      setSelectedAddress(null)
      setAddressSuggestions([])
    }
  }

  // Appelée quand on touche la carte ou qu'on déplace l'épingle
  function chooseManualPoint(latitude: number, longitude: number) {
    updateLocation({
      latitude,
      longitude,
      accuracy: null,
      source: 'manual',
      addressLabel: null,
    })
  }

  // Appelée quand on choisit une adresse dans la liste de propositions
  function selectAddress(address: AddressSuggestion) {
    setSelectedAddress(address)
    setAddressQuery(address.label)
    setAddressSuggestions([])
    setAddressSearchError('')
    setHasSearchedAddresses(false)

    updateLocation({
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
      // Sur mobile, il faut demander la permission avant de lire la position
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

      updateLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracy: position.coords.accuracy,
        source: 'geolocation',
        addressLabel: null,
      })
    } catch {
      setLocationError(
        'Votre position est indisponible. Vérifiez que la localisation est activée, ou choisissez le lieu sur la carte.',
      )
    } finally {
      setIsLocating(false)
    }
  }

  // Bouton Confirmer. On envoie le point au serveur pour détecter les zones
  // dans un rayon de 20 m, puis on passe à l'étape 2.
  async function confirmPosition() {
    if (!location) {
      return
    }

    setDetectionError('')
    setIsDetectingZones(true)

    try {
      const detection = await detectZones({
        latitude: location.latitude,
        longitude: location.longitude,
        radiusM: 20,
      })

      // Une nouvelle position remet à zéro les choix des étapes suivantes
      updateReportDraft({
        location,
        detection,
        detectedContexts: [],
        selectedContext: null,
        selectedCategory: null,
      })

      router.push('/signalement/zone')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        router.replace('/connexion')
        return
      }

      setDetectionError(
        error instanceof ApiError
          ? error.message
          : 'Impossible de détecter les zones autour de cette position.',
      )
    } finally {
      setIsDetectingZones(false)
    }
  }

  const locationMethod =
    location?.source === 'geolocation'
      ? 'Position de l’appareil'
      : location?.source === 'address'
        ? 'Adresse recherchée'
        : 'Sélection manuelle'

  const showNoResult =
    !isSearchingAddresses &&
    hasSearchedAddresses &&
    !addressSearchError &&
    addressSuggestions.length === 0

  const isConfirmDisabled = !location || isDetectingZones

  return (
    <View style={styles.screen}>
      {/* Carte plein écran */}
      <MapView
        ref={mapReference}
        style={StyleSheet.absoluteFill}
        initialRegion={
          location
            ? { latitude: location.latitude, longitude: location.longitude, ...closeZoom }
            : montrealRegion
        }
        showsUserLocation={location?.source === 'geolocation'}
        toolbarEnabled={false}
        scrollEnabled
        zoomEnabled
        onPress={(event) => {
          const { latitude, longitude } = event.nativeEvent.coordinate
          chooseManualPoint(latitude, longitude)
        }}
      >
        {location && (
          <Marker
            coordinate={{ latitude: location.latitude, longitude: location.longitude }}
            draggable
            anchor={{ x: 0.5, y: 1 }}
            onDragEnd={(event) => {
              const { latitude, longitude } = event.nativeEvent.coordinate
              chooseManualPoint(latitude, longitude)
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
          accessibilityLabel="Retour à l’accueil"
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

      {/* Panneau du bas */}
      <KeyboardAvoidingView
        style={styles.sheetWrapper}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        pointerEvents="box-none"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Utiliser ma position"
          disabled={isLocating}
          onPress={useCurrentLocation}
          style={styles.locateButton}
        >
          {isLocating ? (
            <ActivityIndicator color={colors.navy} />
          ) : (
            <LocateFixed size={24} color={colors.navy} />
          )}
        </Pressable>

        <View style={styles.sheet}>
          <View style={styles.handle} />

          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetContent}
          >
            <StepProgress step={1} />

            <View style={styles.sheetIntro}>
              <Text style={stepStyles.eyebrow}>Étape 1 sur 4</Text>
              <Text style={stepStyles.title}>Où est le problème ?</Text>
            </View>

            {/* Recherche d'adresse */}
            <View>
              <View style={styles.searchInput}>
                <Search size={20} color={ui.orangeIcon} />

                <TextInput
                  value={addressQuery}
                  onChangeText={(text) => {
                    setAddressQuery(text)
                    setSelectedAddress(null)
                  }}
                  placeholder="Ex. 657, 1re avenue"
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
                      <MapPin size={18} color={ui.orangeIcon} />
                      <Text style={styles.suggestionText}>{address.label}</Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {showNoResult && <Text style={styles.searchMessage}>Aucune adresse trouvée.</Text>}

              {addressSearchError !== '' && (
                <Text style={[styles.searchMessage, styles.searchError]}>
                  {addressSearchError}
                </Text>
              )}
            </View>

            {locationError !== '' && <ErrorMessage message={locationError} />}

            {location ? (
              <View style={styles.selectedLocation}>
                <View style={styles.selectedIcon}>
                  <Navigation size={20} color={ui.orangeIcon} />
                </View>

                <View style={styles.selectedText}>
                  <Text style={styles.selectedTitle} numberOfLines={2}>
                    {location.addressLabel ??
                      `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`}
                  </Text>
                  <Text style={styles.selectedDetail}>
                    {locationMethod}
                    {location.accuracy !== null
                      ? ` · ± ${Math.round(location.accuracy)} m`
                      : ''}
                  </Text>
                </View>

                <CircleCheck size={24} color={ui.success} />
              </View>
            ) : (
              <Text style={styles.mapInstruction}>
                Recherchez une adresse, utilisez votre position ou touchez la carte.
              </Text>
            )}

            {detectionError !== '' && <ErrorMessage message={detectionError} />}

            <Pressable
              accessibilityRole="button"
              disabled={isConfirmDisabled}
              onPress={confirmPosition}
              style={[stepStyles.primaryButton, isConfirmDisabled && stepStyles.buttonDisabled]}
            >
              {isDetectingZones && <ActivityIndicator color={colors.white} />}
              <Text style={stepStyles.primaryButtonText}>
                {isDetectingZones ? 'Détection des zones…' : 'Confirmer ce lieu'}
              </Text>
            </Pressable>

            <View style={{ height: Math.max(insets.bottom, 16) }} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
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
  screen: {
    flex: 1,
    backgroundColor: '#EDE9E0',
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

  // Épingle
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
    maxHeight: '72%',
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
    gap: 16,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetIntro: {
    gap: 2,
  },

  // Recherche d'adresse
  searchInput: {
    height: 54,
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
    height: 54,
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
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
  },
  suggestionPressed: {
    backgroundColor: ui.selectedBackground,
  },
  suggestionText: {
    flex: 1,
    color: colors.navy,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 19,
  },
  searchMessage: {
    marginTop: 8,
    marginHorizontal: 4,
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
  },
  searchError: {
    color: ui.error,
  },

  // Position choisie
  selectedLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.white,
  },
  selectedIcon: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 13,
    backgroundColor: '#FFF1D2',
  },
  selectedText: {
    flex: 1,
    gap: 1,
  },
  selectedTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16,
  },
  selectedDetail: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
  },
  mapInstruction: {
    color: ui.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 14,
    lineHeight: 20,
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
})
