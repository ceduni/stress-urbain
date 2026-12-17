// Structure générale du site : le menu à gauche, et la page choisie à droite.
// Chaque adresse (/, /carte, /signalements, /priorites) affiche une page différente.
// Tant qu'aucun urbaniste n'est connecté, on affiche seulement la page de connexion.

import { Navigate, Route, Routes } from 'react-router-dom'

import { useAuth } from './components/AuthContext'
import { Sidebar } from './components/Sidebar'
import { CartePage } from './pages/CartePage'
import { ConnexionPage } from './pages/ConnexionPage'
import { PrioritesPage } from './pages/PrioritesPage'
import { SignalementsPage } from './pages/SignalementsPage'
import { VueEnsemblePage } from './pages/VueEnsemblePage'

export function App() {
  const { user, isLoading } = useAuth()

  // On attend de savoir si quelqu'un est déjà connecté
  if (isLoading) {
    return <div className="login-screen" />
  }

  if (!user) {
    return <ConnexionPage />
  }

  return (
    <div className="layout">
      <Sidebar />

      <main className="main">
        <Routes>
          <Route path="/" element={<VueEnsemblePage />} />
          <Route path="/carte" element={<CartePage />} />
          <Route path="/signalements" element={<SignalementsPage />} />
          <Route path="/priorites" element={<PrioritesPage />} />
          {/* Adresse inconnue : retour à la vue d'ensemble */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
