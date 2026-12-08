// Écran du profil de l'utilisateur connecté, avec ses infos et la déconnexion

import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { BottomNavigation } from '@/components/BottomNavigation'
import { ErrorMessage } from '@/components/ErrorMessage'
import { LoadingState } from '@/components/LoadingState'
import { MascotCompanion } from '@/components/mascot/MascotCompanion'
import { mascotLines, pick, type MascotLine } from '@/components/mascot/mascotMessages'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { logout, type AgeGroup } from '@/services/authApi'
import { cardShadow, colors, fonts } from '@/theme'

// Texte affiché pour chaque tranche d'âge
const ageLabels: Record<AgeGroup, string> = {
  '18_24': '18-24 ans',
  '25_44': '25-44 ans',
  '45_64': '45-64 ans',
  '65_plus': '65 ans et plus',
}

// Initiales affichées dans le rond, par exemple "Emna Garna" donne "EG"
function getInitials(fullName: string) {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((namePart) => namePart.charAt(0).toUpperCase())
    .join('')
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets()
  const { user, isLoading, errorMessage, setErrorMessage } = useCurrentUser(
    'Impossible de charger votre profil.',
  )
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  // Ce que dit Noisette. Il dit au revoir pendant la déconnexion.
  const firstName = user?.fullName.split(' ')[0] ?? ''
  const mascotLine = useMemo<MascotLine>(
    () =>
      isLoggingOut
        ? { mood: 'celebrate', text: pick(mascotLines.goodbye) }
        : { mood: 'happy', text: pick(mascotLines.profile(firstName)) },
    [isLoggingOut, firstName],
  )

  // Déconnexion, puis retour à l'écran de connexion
  async function handleLogout() {
    setErrorMessage('')
    setIsLoggingOut(true)

    try {
      // On laisse une seconde à Noisette pour dire au revoir
      await Promise.all([logout(), new Promise((resolve) => setTimeout(resolve, 1200))])

      // dismissAll vide l'historique pour qu'on ne puisse pas
      // revenir au profil avec le bouton retour après la déconnexion
      if (router.canDismiss()) {
        router.dismissAll()
      }
      router.replace('/connexion')
    } catch {
      setErrorMessage('Impossible de vous déconnecter pour le moment.')
      setIsLoggingOut(false)
    }
  }

  if (isLoading) {
    return <LoadingState message="Chargement de votre profil…" />
  }

  if (!user) {
    return (
      <LoadingState
        isError
        message={errorMessage || 'Aucun utilisateur connecté.'}
      />
    )
  }

  const informations = [
    { label: 'Nom complet', value: user.fullName },
    { label: 'Adresse e-mail', value: user.email },
    { label: 'Tranche d’âge', value: ageLabels[user.ageGroup] },
  ]

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.headerSubtitle}>Votre espace personnel</Text>
        <Text style={styles.headerTitle}>Mon profil</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.card, styles.identityCard]}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(user.fullName)}</Text>
          </View>

          <View style={styles.identityText}>
            <Text style={styles.identityName}>{user.fullName}</Text>
            <Text style={styles.identityEmail}>{user.email}</Text>
          </View>
        </View>

        <View style={[styles.card, styles.informationCard]}>
          <Text style={styles.cardTitle}>Mes informations</Text>

          {informations.map(({ label, value }) => (
            <View style={styles.informationRow} key={label}>
              <Text style={styles.informationLabel}>{label}</Text>
              <Text style={styles.informationValue}>{value}</Text>
            </View>
          ))}
        </View>

        {errorMessage !== '' && <ErrorMessage message={errorMessage} />}

        {/* Noisette, juste au-dessus du bouton de déconnexion */}
        <View style={styles.mascot}>
          <MascotCompanion line={mascotLine} size={56} />
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={isLoggingOut}
          onPress={handleLogout}
          style={({ pressed }) => [
            styles.logoutButton,
            pressed && styles.logoutPressed,
            isLoggingOut && styles.logoutDisabled,
          ]}
        >
          <Text style={styles.logoutText}>
            {isLoggingOut ? 'Déconnexion en cours…' : 'Se déconnecter'}
          </Text>
        </Pressable>
      </ScrollView>

      <BottomNavigation active="profil" />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 28,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    backgroundColor: colors.orange,
  },
  headerSubtitle: {
    marginBottom: 6,
    color: colors.text,
    fontFamily: fonts.dmMedium,
    fontSize: 14,
  },
  headerTitle: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 30,
    lineHeight: 34,
  },
  content: {
    gap: 16,
    padding: 20,
  },
  card: {
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    backgroundColor: colors.white,
    ...cardShadow,
  },
  identityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  avatar: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 29,
    backgroundColor: colors.orange,
  },
  avatarText: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
  identityText: {
    flex: 1,
  },
  identityName: {
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 18,
  },
  identityEmail: {
    marginTop: 4,
    color: colors.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
  },
  informationCard: {
    paddingBottom: 6,
  },
  cardTitle: {
    marginBottom: 12,
    color: colors.navy,
    fontFamily: fonts.dmBold,
    fontSize: 16,
  },
  informationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 20,
    paddingVertical: 13,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  informationLabel: {
    color: colors.muted,
    fontFamily: fonts.dmRegular,
    fontSize: 13,
  },
  informationValue: {
    flexShrink: 1,
    color: colors.text,
    fontFamily: fonts.dmBold,
    fontSize: 13,
    textAlign: 'right',
  },
  mascot: {
    alignItems: 'flex-end',
    marginBottom: -8,
  },
  logoutButton: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: colors.navy,
  },
  logoutPressed: {
    backgroundColor: '#17264C',
  },
  logoutDisabled: {
    opacity: 0.65,
  },
  logoutText: {
    color: colors.white,
    fontFamily: fonts.dmBold,
    fontSize: 14,
  },
})
