import { router, type Href } from 'expo-router'
import type { FC } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { SvgProps } from 'react-native-svg'

import {
  NavigationAccueil,
  NavigationCarte,
  NavigationProfil,
  NavigationSignaler,
} from '@/assets/icons'
import { cardShadow, colors, fonts } from '@/theme'

type TabName = 'accueil' | 'carte' | 'signaler' | 'profil'

type NavigationItem = {
  name: TabName
  label: string
  Icon: FC<SvgProps>
  path?: Href
}

// Les 4 onglets du menu, avec leur icône et l'écran à ouvrir
const navigationItems: NavigationItem[] = [
  { name: 'accueil', label: 'Accueil', Icon: NavigationAccueil, path: '/accueil' },
  { name: 'carte', label: 'Carte', Icon: NavigationCarte, path: '/carte' },
  {
    name: 'signaler',
    label: 'Signaler',
    Icon: NavigationSignaler,
    path: '/signalement/localisation',
  },
  { name: 'profil', label: 'Profil', Icon: NavigationProfil, path: '/profil' },
]

// Menu en bas des écrans Accueil, Carte et Profil.
// active indique l'onglet de l'écran actuel, affiché en orange.
export function BottomNavigation({ active }: { active: TabName }) {
  const insets = useSafeAreaInsets()

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.navigation,
        { paddingBottom: Math.max(insets.bottom, 12) + 8 },
      ]}
    >
      {navigationItems.map(({ name, label, Icon, path }) => {
        const isActive = name === active

        return (
          <Pressable
            key={name}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            style={styles.item}
            onPress={() => {
              if (!path || isActive) {
                return
              }

              // Signaler ouvre le parcours par-dessus l'écran actuel,
              // les autres onglets remplacent l'écran
              if (name === 'signaler') {
                router.push(path)
              } else {
                router.replace(path)
              }
            }}
          >
            <View
              style={[
                styles.iconBackground,
                isActive && styles.iconBackgroundActive,
              ]}
            >
              <Icon />
            </View>

            <Text style={[styles.label, isActive && styles.labelActive]}>
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  navigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    paddingHorizontal: 36,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  item: {
    alignItems: 'center',
    gap: 4,
    minWidth: 44,
  },
  iconBackground: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: colors.iconBackground,
  },
  iconBackgroundActive: {
    backgroundColor: colors.orange,
  },
  label: {
    color: colors.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 11,
  },
  labelActive: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
  },
})
