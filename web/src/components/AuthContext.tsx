// Garde en mémoire l'urbaniste connecté, pour tout le site.
// Au chargement, on demande au serveur qui est connecté (cookie de session).
// Un compte citoyen n'est pas accepté : on le déconnecte tout de suite.

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { ApiError, getCurrentUser, login as apiLogin, logout as apiLogout, type User } from '../services/api'

type AuthValue = {
  user: User | null
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

const noAccessMessage = 'Ce compte n’a pas accès au site des urbanistes.'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Au démarrage : y a-t-il déjà un urbaniste connecté ?
  useEffect(() => {
    getCurrentUser()
      .then(({ user: current }) => setUser(current.role === 'urbanist' ? current : null))
      .catch(() => setUser(null))
      .finally(() => setIsLoading(false))
  }, [])

  async function login(email: string, password: string) {
    const { user: loggedIn } = await apiLogin(email, password)

    if (loggedIn.role !== 'urbanist') {
      await apiLogout().catch(() => undefined)
      throw new ApiError(noAccessMessage, 403)
    }

    setUser(loggedIn)
  }

  async function logout() {
    await apiLogout().catch(() => undefined)
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, isLoading, login, logout }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)

  if (!value) {
    throw new Error('useAuth doit être utilisé dans AuthProvider.')
  }

  return value
}
