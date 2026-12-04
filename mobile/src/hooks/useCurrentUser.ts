// Hook qui charge l'utilisateur connecté, utilisé par l'accueil et le profil.
// Si personne n'est connecté (erreur 401), on renvoie vers l'écran de connexion.
// Il renvoie l'utilisateur, un état de chargement et un message d'erreur.

import { router } from 'expo-router'
import { useEffect, useState } from 'react'

import {
  ApiError,
  getCurrentUser,
  type AuthenticatedUser,
} from '@/services/authApi'

export function useCurrentUser(errorText: string) {
  const [user, setUser] = useState<AuthenticatedUser | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    // Si l'écran se ferme avant la réponse, on ignore la réponse
    let requestWasCancelled = false

    async function loadCurrentUser() {
      try {
        const response = await getCurrentUser()

        if (!requestWasCancelled) {
          setUser(response.user)
        }
      } catch (error) {
        if (requestWasCancelled) {
          return
        }

        if (error instanceof ApiError && error.status === 401) {
          router.replace('/connexion')
          return
        }

        setErrorMessage(
          error instanceof ApiError && error.status === 0
            ? error.message
            : errorText,
        )
      } finally {
        if (!requestWasCancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadCurrentUser()

    return () => {
      requestWasCancelled = true
    }
  }, [errorText])

  return { user, isLoading, errorMessage, setErrorMessage }
}
