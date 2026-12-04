// Écran de choix entre créer un compte et se connecter

import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import {
  Connexion as ConnexionIcon,
  Inscription as InscriptionIcon,
  RepereBienvenue,
} from '@/assets/icons'
import { BackButton } from '@/components/BackButton'
import { colors, fonts } from '@/theme'

export default function AccessScreen() {
  const insets = useSafeAreaInsets()

  return (
    <View style={styles.screen}>
      <View style={[styles.welcome, { paddingTop: insets.top + 13 }]}>
        <BackButton
          label="Retour à la page précédente"
          onPress={() => router.replace('/')}
        />

        <View style={styles.backAccent} />

        <View style={styles.welcomeContent}>
          <View style={styles.logo}>
            <RepereBienvenue accessibilityLabel="Logo CivAlert" />
          </View>

          <Text style={styles.title}>Bienvenue sur{'\n'}CivAlert</Text>

          <Text style={styles.description}>
            Rejoignez la communauté et contribuez à{'\n'}améliorer votre
            quartier.
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.choices,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
      >
        <Text style={styles.label}>CHOISISSEZ UNE OPTION</Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/creer-compte')}
          style={({ pressed }) => [
            styles.accessButton,
            styles.createAccountButton,
            pressed && styles.createAccountPressed,
          ]}
        >
          <InscriptionIcon />
          <Text style={styles.accessButtonText}>Créer un compte</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/connexion')}
          style={({ pressed }) => [
            styles.accessButton,
            styles.loginButton,
            pressed && styles.loginPressed,
          ]}
        >
          <ConnexionIcon />
          <Text style={styles.accessButtonText}>Se connecter</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.navy,
  },

  // Partie supérieure bleu foncé
  welcome: {
    flex: 1,
    paddingHorizontal: 13,
  },
  backAccent: {
    width: 42,
    height: 4,
    marginTop: 9,
    marginLeft: 3,
    borderRadius: 2,
    backgroundColor: colors.orangeButton,
  },
  welcomeContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 30,
  },
  logo: {
    width: 84,
    height: 88,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: '#876640',
    borderRadius: 26,
    backgroundColor: '#303340',
  },
  title: {
    marginTop: 28,
    color: colors.white,
    fontFamily: fonts.balooExtraBold,
    fontSize: 34,
    lineHeight: 40,
    textAlign: 'center',
  },
  description: {
    marginTop: 18,
    color: colors.mutedBlue,
    fontFamily: fonts.dmMedium,
    fontSize: 15.5,
    lineHeight: 25,
    textAlign: 'center',
  },

  // Panneau inférieur
  choices: {
    gap: 17,
    paddingTop: 42,
    paddingHorizontal: 12,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.background,
  },
  label: {
    marginBottom: 2,
    color: colors.sectionLabel,
    fontFamily: fonts.dmBold,
    fontSize: 12,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  accessButton: {
    height: 65,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 20,
  },
  accessButtonText: {
    color: colors.navy,
    fontFamily: fonts.balooBold,
    fontSize: 18,
  },
  createAccountButton: {
    backgroundColor: colors.orangeButton,
    shadowColor: '#C77D0D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.13,
    shadowRadius: 12,
    elevation: 4,
  },
  createAccountPressed: {
    backgroundColor: '#FFB43D',
  },
  loginButton: {
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  loginPressed: {
    backgroundColor: '#F9FBFF',
    borderColor: '#CEDBED',
  },
})
