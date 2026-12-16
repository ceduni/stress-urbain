// Onglet Carte, avec les signalements de tous les citoyens autour de soi.
// Les signalements sont anonymes, on montre juste la catégorie, la zone, la date et le statut.
// Orange pour mes signalements, bleu foncé pour ceux des autres.
// On peut filtrer par auteur, période, statut, zone et catégorie.
// Sur iPhone la carte est Apple Maps, sur Android c'est Google Maps.

import * as Location from 'expo-location'
import { router, useFocusEffect } from 'expo-router'
import { ChevronRight, LocateFixed, SlidersHorizontal, X } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import MapView, { Marker, type Region } from 'react-native-maps'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BottomNavigation } from '@/components/BottomNavigation'
import { MascotCompanion } from '@/components/mascot/MascotCompanion'
import { mascotLines, pick, type MascotLine } from '@/components/mascot/mascotMessages'
import { getCategoryIcon } from '@/components/categoryIcons'
import { ApiError } from '@/services/authApi'
import {
  defaultMapFilters,
  formatRelativeDate,
  getMapReports,
  statusColors,
  statusLabels,
  type MapFilters,
  type MapReport,
} from '@/services/reportApi'
import { getZoneCategories, type ProblemCategory } from '@/services/zoneApi'
import { cardShadow, colors, fonts } from '@/theme'

// Vue de départ, centrée sur Montréal
// Vue de départ, toute l'île de Montréal
const montrealRegion: Region = {
  latitude: 45.555,
  longitude: -73.715,
  latitudeDelta: 0.3,
  longitudeDelta: 0.42,
}

// Vrai si le point est dans la région de Montréal (l'île et un peu autour)
function isNearMontreal(latitude: number, longitude: number) {
  return latitude > 45.3 && latitude < 45.8 && longitude > -74.1 && longitude < -73.3
}

// Les 8 zones qu'on peut choisir dans les filtres
const zoneOptions = [
  { code: 'school', name: 'École' },
  { code: 'daycare', name: 'Garderie' },
  { code: 'transit_station', name: 'Station de transport' },
  { code: 'bike_path', name: 'Piste cyclable' },
  { code: 'residential_street', name: 'Rue résidentielle' },
  { code: 'health_facility', name: 'Hôpital ou clinique' },
  { code: 'park', name: 'Parc ou aire de jeux' },
  { code: 'senior_residence', name: 'Résidence pour aînés' },
]

// Couleur de chaque niveau de stress, du vert au rouge
const stressColors = ['#3FA36B', '#9BC53D', '#FFC233', '#FF8A3D', '#E5484D']

// Nombre de filtres différents de la valeur par défaut, affiché sur le bouton
function countActiveFilters(filters: MapFilters) {
  return (
    (filters.owner !== 'all' ? 1 : 0) +
    (filters.period !== 'all' ? 1 : 0) +
    (filters.status !== 'all' ? 1 : 0) +
    (filters.zone ? 1 : 0) +
    (filters.category ? 1 : 0)
  )
}

// Charge les catégories d'une zone. Pour une station, on réunit bus et métro.
async function loadCategoriesForZone(zoneCode: string) {
  if (zoneCode !== 'transit_station') {
    const result = await getZoneCategories(zoneCode, 'all')
    return result.categories
  }

  const [bus, metro] = await Promise.all([
    getZoneCategories(zoneCode, 'bus'),
    getZoneCategories(zoneCode, 'metro_rail'),
  ])
  const byCode = new Map<string, ProblemCategory>()
  for (const category of [...bus.categories, ...metro.categories]) {
    byCode.set(category.code, category)
  }
  return [...byCode.values()].sort((first, second) => first.displayOrder - second.displayOrder)
}

export default function MapScreen() {
  const insets = useSafeAreaInsets()
  const mapReference = useRef<MapView>(null)
  const regionReference = useRef<Region>(montrealRegion)
  const requestTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestController = useRef<AbortController | null>(null)

  const [reports, setReports] = useState<MapReport[]>([])
  const [isLimited, setIsLimited] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [showsUserLocation, setShowsUserLocation] = useState(false)
  const [selectedReport, setSelectedReport] = useState<MapReport | null>(null)

  // Position actuelle de la carte. On la garde dans l'état et on la redonne à la carte
  // à chaque affichage. Sinon, sur iPhone, la carte revient à sa position de départ
  // dès que l'écran se met à jour (par exemple quand les signalements arrivent).
  const [mapRegion, setMapRegion] = useState<Region>(montrealRegion)

  // Sur iPhone, une position donnée avant que la carte soit prête est ignorée,
  // et la carte s'ouvre alors très dézoomée. On attend donc qu'elle soit prête.
  const [isMapReady, setIsMapReady] = useState(false)

  // Filtres appliqués à la carte, et brouillon modifié dans la fenêtre de filtres
  const [filters, setFilters] = useState<MapFilters>(defaultMapFilters)
  const [draftFilters, setDraftFilters] = useState<MapFilters>(defaultMapFilters)
  const [filtersVisible, setFiltersVisible] = useState(false)
  const [categories, setCategories] = useState<ProblemCategory[]>([])
  const [categoriesLoading, setCategoriesLoading] = useState(false)

  const activeFilterCount = countActiveFilters(filters)

  // Demande au serveur les signalements dans le rectangle visible, avec les filtres.
  // Une nouvelle demande annule la précédente si elle n'est pas finie.
  const loadReports = useCallback(async (region: Region, currentFilters: MapFilters) => {
    requestController.current?.abort()
    const controller = new AbortController()
    requestController.current = controller
    setIsLoading(true)

    try {
      const result = await getMapReports(
        {
          minLatitude: region.latitude - region.latitudeDelta / 2,
          maxLatitude: region.latitude + region.latitudeDelta / 2,
          minLongitude: region.longitude - region.longitudeDelta / 2,
          maxLongitude: region.longitude + region.longitudeDelta / 2,
        },
        currentFilters,
        controller.signal,
      )

      setReports(result.reports)
      setIsLimited(result.isLimited)
      setErrorMessage('')

      // Si le signalement sélectionné n'est plus dans la liste, on ferme sa carte
      setSelectedReport((selected) =>
        selected && result.reports.some((report) => report.id === selected.id) ? selected : null,
      )
    } catch (error) {
      if (controller.signal.aborted) {
        return
      }
      if (error instanceof ApiError && error.status === 401) {
        router.replace('/connexion')
        return
      }
      setErrorMessage('Impossible de charger les signalements.')
    } finally {
      if (requestController.current === controller) {
        setIsLoading(false)
      }
    }
  }, [])

  // Recharge la carte à chaque fois qu'on revient sur l'onglet ou qu'on change les filtres
  useFocusEffect(
    useCallback(() => {
      void loadReports(regionReference.current, filters)
    }, [loadReports, filters]),
  )

  // Quand la carte est prête, on la centre sur l'utilisateur s'il a déjà donné
  // la permission et qu'il est à Montréal. Sinon, elle reste sur toute l'île.
  const centerOnUserAtStart = useCallback(async () => {
    const permission = await Location.getForegroundPermissionsAsync()

    if (!permission.granted) {
      return
    }

    setShowsUserLocation(true)
    const position = await Location.getLastKnownPositionAsync()

    if (position && isNearMontreal(position.coords.latitude, position.coords.longitude)) {
      mapReference.current?.animateToRegion(
        {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          latitudeDelta: 0.03,
          longitudeDelta: 0.03,
        },
        600,
      )
    }
  }, [])

  // Arrête les chargements en cours quand on quitte l'écran
  useEffect(() => {
    return () => {
      if (requestTimer.current) {
        clearTimeout(requestTimer.current)
      }
      requestController.current?.abort()
    }
  }, [])

  // Charge les catégories quand on choisit une zone dans la fenêtre de filtres
  useEffect(() => {
    if (!draftFilters.zone) {
      setCategories([])
      return
    }

    let cancelled = false
    setCategoriesLoading(true)

    loadCategoriesForZone(draftFilters.zone)
      .then((result) => {
        if (!cancelled) setCategories(result)
      })
      .catch(() => {
        if (!cancelled) setCategories([])
      })
      .finally(() => {
        if (!cancelled) setCategoriesLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [draftFilters.zone])

  // Bouton de localisation. On demande la permission GPS, puis on centre la carte.
  async function centerOnUser() {
    const permission = await Location.requestForegroundPermissionsAsync()

    if (!permission.granted) {
      setErrorMessage("L'accès à votre position a été refusé.")
      return
    }

    setShowsUserLocation(true)

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })

    mapReference.current?.animateToRegion(
      {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        latitudeDelta: 0.015,
        longitudeDelta: 0.015,
      },
      600,
    )
  }

  // Les petits boutons rapides au-dessus de la carte changent un filtre directement
  function toggleQuickFilter(change: Partial<MapFilters>, isOn: boolean) {
    setFilters((current) => ({
      ...current,
      ...(isOn
        ? Object.fromEntries(
            Object.keys(change).map((key) => [key, defaultMapFilters[key as keyof MapFilters]]),
          )
        : change),
    }))
  }

  function openFilters() {
    setDraftFilters(filters)
    setFiltersVisible(true)
  }

  function applyFilters() {
    setFilters(draftFilters)
    setFiltersVisible(false)
  }

  function resetFilters() {
    setDraftFilters(defaultMapFilters)
  }

  const cardBottom = Math.max(insets.bottom, 12) + 96
  const isEmpty = !isLoading && reports.length === 0 && errorMessage === ''

  // Ce que dit Noisette, selon ce qu'on voit sur la carte
  const selectedIsMine = selectedReport?.isMine
  const mascotLine = useMemo<MascotLine>(() => {
    if (selectedIsMine !== undefined) {
      return selectedIsMine
        ? { mood: 'happy', text: pick(mascotLines.mapMine) }
        : { mood: 'curious', text: pick(mascotLines.mapOther) }
    }
    if (isEmpty) {
      return activeFilterCount > 0
        ? { mood: 'curious', text: pick(mascotLines.mapEmptyFiltered) }
        : { mood: 'happy', text: pick(mascotLines.mapEmpty) }
    }
    if (activeFilterCount > 0) {
      return { mood: 'happy', text: pick(mascotLines.mapFiltered) }
    }
    return { mood: 'happy', text: pick(mascotLines.map) }
  }, [selectedIsMine, isEmpty, activeFilterCount])

  return (
    <View style={styles.screen}>
      <MapView
        ref={mapReference}
        style={StyleSheet.absoluteFill}
        initialRegion={montrealRegion}
        region={isMapReady ? mapRegion : undefined}
        onMapReady={() => {
          setIsMapReady(true)
          void centerOnUserAtStart()
        }}
        showsUserLocation={showsUserLocation}
        toolbarEnabled={false}
        scrollEnabled
        zoomEnabled
        onPress={(event) => {
          // Un toucher sur un point ouvre sa carte, un toucher ailleurs la ferme
          if (event.nativeEvent.action !== 'marker-press') {
            setSelectedReport(null)
          }
        }}
        onRegionChangeComplete={(region) => {
          regionReference.current = region
          setMapRegion(region)

          // Attend que la carte soit immobile avant de recharger
          if (requestTimer.current) {
            clearTimeout(requestTimer.current)
          }
          requestTimer.current = setTimeout(() => void loadReports(region, filters), 400)
        }}
      >
        {reports.map((report) => (
          <ReportMarker
            key={report.id}
            report={report}
            isSelected={selectedReport?.id === report.id}
            onPress={() => setSelectedReport(report)}
          />
        ))}
      </MapView>

      {/* En-tête flottant avec le nombre de signalements et le bouton de filtres */}
      <View style={[styles.topArea, { top: insets.top + 10 }]} pointerEvents="box-none">
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.headerTitle}>Carte des signalements</Text>
            <Text style={styles.headerSubtitle}>
              {reports.length} signalement{reports.length > 1 ? 's' : ''} dans cette zone
            </Text>
          </View>

          {isLoading && <ActivityIndicator color={colors.orange} />}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Filtres, ${activeFilterCount} actifs`}
            onPress={openFilters}
            style={[styles.filterButton, activeFilterCount > 0 && styles.filterButtonActive]}
          >
            <SlidersHorizontal
              size={20}
              color={activeFilterCount > 0 ? colors.navy : colors.white}
            />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </Pressable>
        </View>

        {/* Filtres rapides */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.quickRow}
        >
          <QuickChip
            label="Les miens"
            dotColor={colors.orange}
            isOn={filters.owner === 'mine'}
            onPress={() => toggleQuickFilter({ owner: 'mine' }, filters.owner === 'mine')}
          />
          <QuickChip
            label="7 derniers jours"
            isOn={filters.period === '7'}
            onPress={() => toggleQuickFilter({ period: '7' }, filters.period === '7')}
          />
          <QuickChip
            label="En cours"
            isOn={filters.status === 'open'}
            onPress={() => toggleQuickFilter({ status: 'open' }, filters.status === 'open')}
          />
          <QuickChip
            label="Résolus"
            isOn={filters.status === 'resolved'}
            onPress={() =>
              toggleQuickFilter({ status: 'resolved' }, filters.status === 'resolved')
            }
          />
        </ScrollView>

        {errorMessage !== '' && <Text style={styles.error}>{errorMessage}</Text>}

        {isLimited && (
          <Text style={styles.notice}>Trop de signalements ici, zoomez pour tout voir.</Text>
        )}

        {isEmpty && (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>
              {activeFilterCount > 0
                ? 'Aucun signalement avec ces filtres ici.'
                : 'Aucun signalement dans cette zone.'}
            </Text>
            {activeFilterCount > 0 && (
              <Pressable
                accessibilityRole="button"
                onPress={() => setFilters(defaultMapFilters)}
                style={styles.emptyButton}
              >
                <Text style={styles.emptyButtonText}>Effacer</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Bouton pour se recentrer */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Centrer sur ma position"
        onPress={() => void centerOnUser()}
        style={[styles.locateButton, { bottom: cardBottom + (selectedReport ? 150 : 16) }]}
      >
        <LocateFixed size={22} color={colors.navy} />
      </Pressable>

      {/* Noisette, en bas à gauche, au-dessus de la barre du bas */}
      {!filtersVisible && (
        <View
          style={[styles.mascot, { bottom: cardBottom + (selectedReport ? 150 : 16) }]}
          pointerEvents="box-none"
        >
          <MascotCompanion line={mascotLine} size={72} bubbleSide="right" autoHideMs={7000} />
        </View>
      )}

      {/* Carte du signalement choisi sur la carte */}
      {selectedReport && (
        <SelectedReportCard
          report={selectedReport}
          bottom={cardBottom}
          onClose={() => setSelectedReport(null)}
        />
      )}

      <View style={styles.navigation} pointerEvents="box-none">
        <BottomNavigation active="carte" />
      </View>

      {/* Fenêtre de filtres, qui monte du bas de l'écran.
          On ne l'affiche que quand elle est ouverte. Sur iPhone, une fenêtre
          Modal cachée peut encore bloquer les gestes sur la carte. */}
      {filtersVisible && (
        <Modal
          visible
          transparent
          animationType="slide"
          onRequestClose={() => setFiltersVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <Pressable
              accessibilityLabel="Fermer les filtres"
              style={StyleSheet.absoluteFill}
              onPress={() => setFiltersVisible(false)}
            />
            <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Filtres</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Fermer"
                  onPress={() => setFiltersVisible(false)}
                  style={styles.closeButton}
                >
                  <X size={20} color={colors.navy} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={styles.sheetContent}>
                <FilterSection title="Signalements">
                  <OptionChip
                    label="Tous"
                    isOn={draftFilters.owner === 'all'}
                    onPress={() => setDraftFilters({ ...draftFilters, owner: 'all' })}
                  />
                  <OptionChip
                    label="Les miens"
                    isOn={draftFilters.owner === 'mine'}
                    onPress={() => setDraftFilters({ ...draftFilters, owner: 'mine' })}
                  />
                </FilterSection>

                <FilterSection title="Période">
                  <OptionChip
                    label="7 jours"
                    isOn={draftFilters.period === '7'}
                    onPress={() => setDraftFilters({ ...draftFilters, period: '7' })}
                  />
                  <OptionChip
                    label="30 jours"
                    isOn={draftFilters.period === '30'}
                    onPress={() => setDraftFilters({ ...draftFilters, period: '30' })}
                  />
                  <OptionChip
                    label="Tout"
                    isOn={draftFilters.period === 'all'}
                    onPress={() => setDraftFilters({ ...draftFilters, period: 'all' })}
                  />
                </FilterSection>

                <FilterSection title="Statut">
                  <OptionChip
                    label="Tous"
                    isOn={draftFilters.status === 'all'}
                    onPress={() => setDraftFilters({ ...draftFilters, status: 'all' })}
                  />
                  <OptionChip
                    label="En cours"
                    isOn={draftFilters.status === 'open'}
                    onPress={() => setDraftFilters({ ...draftFilters, status: 'open' })}
                  />
                  <OptionChip
                    label="Résolus"
                    isOn={draftFilters.status === 'resolved'}
                    onPress={() => setDraftFilters({ ...draftFilters, status: 'resolved' })}
                  />
                </FilterSection>

                {/* Changer de zone efface la catégorie, car la liste change */}
                <FilterSection title="Zone">
                  <OptionChip
                    label="Toutes"
                    isOn={draftFilters.zone === null}
                    onPress={() => setDraftFilters({ ...draftFilters, zone: null, category: null })}
                  />
                  {zoneOptions.map((zone) => (
                    <OptionChip
                      key={zone.code}
                      label={zone.name}
                      isOn={draftFilters.zone === zone.code}
                      onPress={() =>
                        setDraftFilters({ ...draftFilters, zone: zone.code, category: null })
                      }
                    />
                  ))}
                </FilterSection>

                {draftFilters.zone && (
                  <FilterSection title="Catégorie">
                    {categoriesLoading ? (
                      <ActivityIndicator color={colors.orange} />
                    ) : (
                      <>
                        <OptionChip
                          label="Toutes"
                          isOn={draftFilters.category === null}
                          onPress={() => setDraftFilters({ ...draftFilters, category: null })}
                        />
                        {categories.map((category) => (
                          <OptionChip
                            key={category.code}
                            label={category.name}
                            isOn={draftFilters.category === category.code}
                            onPress={() =>
                              setDraftFilters({ ...draftFilters, category: category.code })
                            }
                          />
                        ))}
                      </>
                    )}
                  </FilterSection>
                )}
              </ScrollView>

              <View style={styles.sheetActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={resetFilters}
                  style={styles.resetButton}
                >
                  <Text style={styles.resetButtonText}>Réinitialiser</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={applyFilters}
                  style={styles.applyButton}
                >
                  <Text style={styles.applyButtonText}>Appliquer</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  )
}

// Petit bouton rapide au-dessus de la carte
function QuickChip({
  label,
  isOn,
  dotColor,
  onPress,
}: {
  label: string
  isOn: boolean
  dotColor?: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isOn }}
      onPress={onPress}
      style={[styles.quickChip, isOn && styles.quickChipOn]}
    >
      {dotColor && <View style={[styles.quickDot, { backgroundColor: dotColor }]} />}
      <Text style={[styles.quickChipText, isOn && styles.quickChipTextOn]}>{label}</Text>
    </Pressable>
  )
}

// Un groupe de choix dans la fenêtre de filtres
function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionOptions}>{children}</View>
    </View>
  )
}

// Un choix dans la fenêtre de filtres
function OptionChip({
  label,
  isOn,
  onPress,
}: {
  label: string
  isOn: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isOn }}
      onPress={onPress}
      style={[styles.option, isOn && styles.optionOn]}
    >
      <Text style={[styles.optionText, isOn && styles.optionTextOn]}>{label}</Text>
    </Pressable>
  )
}

// Carte en bas de l'écran pour le signalement touché sur la carte.
// Le lien vers le détail n'apparaît que pour mes propres signalements.
// Marqueur de la carte avec l'icône de la catégorie du signalement.
// Orange si c'est mon signalement, bleu foncé sinon. Plus grand s'il est sélectionné.
function ReportMarker({
  report,
  isSelected,
  onPress,
}: {
  report: MapReport
  isSelected: boolean
  onPress: () => void
}) {
  const Icon = getCategoryIcon(report.categoryCode)

  // Sur iPhone, un marqueur dessiné à la main ralentit la carte s'il se redessine
  // tout le temps. On le laisse se dessiner un court moment, puis on le fige.
  const [tracksViewChanges, setTracksViewChanges] = useState(true)
  useEffect(() => {
    setTracksViewChanges(true)
    const timer = setTimeout(() => setTracksViewChanges(false), 500)
    return () => clearTimeout(timer)
  }, [isSelected])

  const size = isSelected ? 42 : 34
  const background = report.isMine ? colors.orange : colors.navy

  return (
    <Marker
      coordinate={{ latitude: report.latitude, longitude: report.longitude }}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={tracksViewChanges}
      onPress={(event) => {
        event.stopPropagation()
        onPress()
      }}
    >
      <View style={styles.markerWrapper}>
        <View
          style={[
            styles.markerBubble,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: background },
          ]}
        >
          <Icon size={isSelected ? 22 : 18} color={colors.white} strokeWidth={2.2} />
        </View>
        <View style={[styles.markerTail, { borderTopColor: background }]} />
      </View>
    </Marker>
  )
}

function SelectedReportCard({
  report,
  bottom,
  onClose,
}: {
  report: MapReport
  bottom: number
  onClose: () => void
}) {
  const status = statusColors[report.status]
  const levelColor = stressColors[report.stressLevel - 1] ?? colors.muted

  return (
    <View style={[styles.reportCard, { bottom }]}>
      <View style={styles.reportCardTop}>
        <View
          style={[
            styles.reportDot,
            { backgroundColor: report.isMine ? colors.orange : colors.navy },
          ]}
        />
        <Text style={styles.reportOwner}>
          {report.isMine ? 'Mon signalement' : 'Signalement anonyme'}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: status.background }]}>
          <Text style={[styles.statusText, { color: status.text }]}>
            {statusLabels[report.status]}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Fermer"
          onPress={onClose}
          style={styles.reportClose}
        >
          <X size={18} color={colors.muted} />
        </Pressable>
      </View>

      <Text style={styles.reportTitle}>{report.categoryName}</Text>
      <Text style={styles.reportMeta}>
        {report.zoneName ?? 'Zone inconnue'} · {formatRelativeDate(report.createdAt)}
      </Text>

      <View style={styles.reportBottom}>
        <View
          accessible
          accessibilityLabel={`Stress ${report.stressLevel} sur 5`}
          style={styles.stressRow}
        >
          {stressColors.map((color, index) => (
            <View
              key={color}
              style={[
                styles.stressBar,
                { backgroundColor: index < report.stressLevel ? levelColor : colors.border },
              ]}
            />
          ))}
          <Text style={styles.stressText}>Stress {report.stressLevel}/5</Text>
        </View>

        {report.isMine && (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/mes-signalements/${report.id}`)}
            style={styles.reportLink}
          >
            <Text style={styles.reportLinkText}>Voir le détail</Text>
            <ChevronRight size={16} color={colors.navy} />
          </Pressable>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  markerWrapper: {
    alignItems: 'center',
    padding: 2,
  },
  markerBubble: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  markerTail: {
    width: 0,
    height: 0,
    marginTop: -1,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },

  screen: {
    flex: 1,
    backgroundColor: '#DCE4E9',
  },
  mascot: {
    position: 'absolute',
    left: 12,
    right: 84,
    alignItems: 'flex-start',
  },
  topArea: {
    position: 'absolute',
    right: 0,
    left: 0,
    gap: 10,
  },
  header: {
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 10,
    borderRadius: 20,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 17,
  },
  headerSubtitle: {
    marginTop: 2,
    color: colors.label,
    fontFamily: fonts.dmRegular,
    fontSize: 12,
  },
  filterButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.navy,
  },
  filterButtonActive: {
    backgroundColor: colors.orange,
  },
  filterBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.white,
    backgroundColor: colors.navy,
  },
  filterBadgeText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 11,
  },
  quickRow: {
    gap: 8,
    paddingHorizontal: 16,
  },
  quickChip: {
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  quickChipOn: {
    backgroundColor: colors.navy,
  },
  quickDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  quickChipText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
  quickChipTextOn: {
    color: colors.white,
  },
  error: {
    marginHorizontal: 16,
    overflow: 'hidden',
    padding: 10,
    borderRadius: 12,
    backgroundColor: colors.errorBackground,
    color: colors.errorText,
    fontFamily: fonts.dmMedium,
    fontSize: 12,
  },
  notice: {
    marginHorizontal: 16,
    overflow: 'hidden',
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#E8F1FC',
    color: '#2F5DA8',
    fontFamily: fonts.dmMedium,
    fontSize: 12,
  },
  emptyBox: {
    marginHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    paddingLeft: 14,
    borderRadius: 14,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  emptyText: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.dmMedium,
    fontSize: 13,
  },
  emptyButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.iconBackground,
  },
  emptyButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
  locateButton: {
    position: 'absolute',
    right: 16,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  navigation: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
  },
  reportCard: {
    position: 'absolute',
    right: 16,
    left: 16,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  reportCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reportDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  reportOwner: {
    flex: 1,
    color: colors.label,
    fontFamily: fonts.dmBold,
    fontSize: 12,
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  statusText: {
    fontFamily: fonts.dmBold,
    fontSize: 12,
  },
  reportClose: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -6,
  },
  reportTitle: {
    marginTop: 6,
    color: colors.navy,
    fontFamily: fonts.balooBold,
    fontSize: 20,
  },
  reportMeta: {
    color: colors.label,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
  },
  reportBottom: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  stressBar: {
    width: 7,
    height: 16,
    borderRadius: 3,
  },
  stressText: {
    marginLeft: 6,
    color: colors.label,
    fontFamily: fonts.dmMedium,
    fontSize: 12,
  },
  reportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#FFF3DC',
  },
  reportLinkText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 13,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(14, 27, 60, 0.45)',
  },
  sheet: {
    maxHeight: '85%',
    paddingTop: 10,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.background,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  sheetTitle: {
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 24,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  sheetContent: {
    gap: 18,
    padding: 20,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    color: colors.label,
    fontFamily: fonts.dmBold,
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sectionOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  option: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  optionOn: {
    borderColor: colors.navy,
    backgroundColor: colors.navy,
  },
  optionText: {
    color: colors.text,
    fontFamily: fonts.dmMedium,
    fontSize: 14,
  },
  optionTextOn: {
    color: colors.white,
    fontFamily: fonts.dmBold,
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  resetButton: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  resetButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
  applyButton: {
    flex: 2,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: colors.orange,
  },
  applyButtonText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 15,
  },
})
