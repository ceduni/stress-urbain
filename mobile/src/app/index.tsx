// Écran de bienvenue, le premier écran de l'application

import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  CercleDecoratif,
  Dechets as DechetsIcon,
  Eclairage as EclairageIcon,
  Fleche as FlecheIcon,
  LogoRepere,
  PageSuivante,
  SilhouetteUrbaine,
  Traverse as TraverseIcon,
  Voirie as VoirieIcon,
} from '@/assets/icons'
import { colors, fonts } from '@/theme'

const reportExamples = [
  { label: 'Traverse non sécurisée', Icon: TraverseIcon },
  { label: 'Voirie dégradée', Icon: VoirieIcon },
  { label: 'Éclairage défaillant', Icon: EclairageIcon },
  { label: 'Déchets abandonnés', Icon: DechetsIcon },
]

export default function WelcomeScreen() {
  const insets = useSafeAreaInsets()
  // Sur les petits écrans (iPhone SE par exemple), les exemples sont un peu plus petits
  const isSmallScreen = useWindowDimensions().height < 760

  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.hero,
          { paddingTop: insets.top + (isSmallScreen ? 12 : 24) },
          isSmallScreen && styles.heroSmall,
        ]}
      >
        <CercleDecoratif style={styles.decorativeCircle} />

        <View style={styles.logoBackground}>
          <LogoRepere accessibilityLabel="Logo de CivAlert" />
        </View>

        <Text style={styles.appName}>CivAlert</Text>
        <Text style={styles.appSubtitle}>SIGNALEMENT URBAIN</Text>

        <SilhouetteUrbaine
          width="100%"
          height={35}
          preserveAspectRatio="none"
          style={styles.citySilhouette}
        />
      </View>

      <View style={styles.reportSection}>
        {/* Exemples seulement, pas des boutons : pas de cadre ni d'ombre */}
        <Text style={[styles.sectionLabel, isSmallScreen && styles.sectionLabelSmall]}>
          CE QUE VOUS POUVEZ SIGNALER
        </Text>

        <View
          style={[styles.reportGrid, isSmallScreen && styles.reportGridSmall]}
          accessibilityRole="list"
        >
          {reportExamples.map(({ label, Icon }) => (
            <View style={styles.reportExample} key={label}>
              <View
                style={[
                  styles.reportIconBackground,
                  isSmallScreen && styles.reportIconBackgroundSmall,
                ]}
              >
                <Icon width={isSmallScreen ? 30 : 40} height={isSmallScreen ? 30 : 40} />
              </View>

              <Text style={styles.reportLabel}>{label}</Text>
            </View>
          ))}
        </View>

        {/* Pas assez de place sur les petits écrans pour cette ligne */}
        {!isSmallScreen && (
          <Text style={styles.moreExamples}>et bien d’autres problèmes du quotidien</Text>
        )}
      </View>

      <View
        style={[
          styles.launchPanel,
          { paddingBottom: Math.max(insets.bottom, 16) + 14 },
        ]}
      >
        <View style={styles.orangeAccent} />

        <Text style={styles.launchTitle}>
          Un problème ?{'\n'}Signalez-le.
        </Text>

        <Text style={styles.launchDescription}>
          Aidez à rendre votre quartier{'\n'}plus sûr et accessible.
        </Text>

        <View style={styles.launchFooter}>
          <View style={styles.pageIndicators} accessibilityElementsHidden>
            <View style={styles.activeIndicator} />
            <PageSuivante width={6} height={6} />
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/acces')}
            style={({ pressed }) => [
              styles.startButton,
              pressed && styles.startButtonPressed,
            ]}
          >
            <Text style={styles.startButtonText}>Commencer</Text>
            <FlecheIcon width={16} height={16} />
          </Pressable>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },

  // En-tête orange
  hero: {
    alignItems: 'center',
    paddingBottom: 50,
    overflow: 'hidden',
    backgroundColor: colors.orange,
  },
  heroSmall: {
    paddingBottom: 40,
  },
  decorativeCircle: {
    position: 'absolute',
    top: -9,
    right: -14,
  },
  logoBackground: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: colors.navy,
  },
  appName: {
    marginTop: 6,
    color: colors.navy,
    fontFamily: fonts.balooExtraBold,
    fontSize: 24,
    lineHeight: 34,
  },
  appSubtitle: {
    color: '#4F575E',
    fontFamily: fonts.dmMedium,
    fontSize: 12,
    letterSpacing: 1.4,
    lineHeight: 20,
  },
  citySilhouette: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
  },

  // Exemples de signalements
  reportSection: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 13,
    paddingVertical: 20,
  },
  sectionLabel: {
    marginBottom: 24,
    color: colors.sectionLabel,
    fontFamily: fonts.dmBold,
    fontSize: 12,
    letterSpacing: 1.05,
    textAlign: 'center',
  },
  sectionLabelSmall: {
    marginBottom: 12,
  },
  reportGridSmall: {
    rowGap: 14,
  },
  reportIconBackgroundSmall: {
    width: 54,
    height: 54,
    borderRadius: 16,
  },
  reportGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 28,
  },
  reportExample: {
    width: '47%',
    alignItems: 'center',
  },
  reportIconBackground: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.iconBackground,
  },
  reportLabel: {
    marginTop: 10,
    paddingHorizontal: 5,
    color: colors.text,
    fontFamily: fonts.balooSemiBold,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  moreExamples: {
    marginTop: 26,
    color: colors.muted,
    fontFamily: fonts.dmMedium,
    fontSize: 13.5,
    textAlign: 'center',
  },

  // Panneau inférieur
  launchPanel: {
    paddingTop: 23,
    paddingHorizontal: 27,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.navy,
  },
  orangeAccent: {
    width: 34,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.orange,
  },
  launchTitle: {
    marginTop: 16,
    color: colors.white,
    fontFamily: fonts.balooExtraBold,
    fontSize: 32,
    lineHeight: 36,
  },
  launchDescription: {
    marginTop: 12,
    marginLeft: 14,
    color: '#9EADC9',
    fontFamily: fonts.dmRegular,
    fontSize: 16,
    lineHeight: 24,
  },
  launchFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 28,
    marginRight: -18,
    marginLeft: -6,
  },
  pageIndicators: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  activeIndicator: {
    width: 29,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.orange,
  },
  startButton: {
    width: 132,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 17,
    paddingRight: 8,
    borderRadius: 20,
    backgroundColor: colors.orange,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
  startButtonPressed: {
    backgroundColor: '#FFBA36',
    transform: [{ translateY: 1 }],
  },
  startButtonText: {
    color: colors.navy,
    fontFamily: fonts.balooBold,
    fontSize: 16,
  },
})
