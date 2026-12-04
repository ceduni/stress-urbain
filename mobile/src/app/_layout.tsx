// Point d'entrée de l'application. Il charge les polices
// et déclare la navigation entre les écrans avec expo-router.
// Avec expo-router, chaque fichier du dossier app devient un écran,
// par exemple app/carte.tsx devient l'écran /carte.

import {
  Baloo2_600SemiBold,
  Baloo2_700Bold,
  Baloo2_800ExtraBold,
} from '@expo-google-fonts/baloo-2'
import {
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import { colors } from '@/theme'

// Garde l'écran de démarrage tant que les polices ne sont pas prêtes
void SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Baloo2_600SemiBold,
    Baloo2_700Bold,
    Baloo2_800ExtraBold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  })

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync()
    }
  }, [fontsLoaded, fontError])

  if (!fontsLoaded && !fontError) {
    return null
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />

      {/* Chaque fichier du dossier app devient un écran.
          Les en-têtes natifs sont masqués car chaque écran a le sien. */}
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.navy },
        }}
      >
        {/* Les flèches retour remplacent l'écran au lieu de revenir en arrière,
            car après une déconnexion l'écran précédent n'existe plus.
            Se connecter et Créer un compte ramènent au choix (acces),
            et le choix ramène à l'écran de bienvenue (index).
            L'animation reste celle d'un retour. */}
        <Stack.Screen name="index" options={{ animationTypeForReplace: 'pop' }} />
        <Stack.Screen name="acces" options={{ animationTypeForReplace: 'pop' }} />
        <Stack.Screen name="accueil" options={{ animation: 'fade' }} />
        <Stack.Screen name="profil" options={{ animation: 'fade' }} />
        <Stack.Screen name="carte" options={{ animation: 'fade' }} />
      </Stack>
    </SafeAreaProvider>
  )
}
