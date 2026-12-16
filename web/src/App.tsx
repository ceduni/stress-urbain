// Structure générale du site : le menu à gauche, et la page choisie à droite.
// Chaque adresse (/, /carte, /signalements) affiche une page différente.

import { Navigate, Route, Routes } from 'react-router-dom'

import { Sidebar } from './components/Sidebar'
import { CartePage } from './pages/CartePage'
import { SignalementsPage } from './pages/SignalementsPage'
import { VueEnsemblePage } from './pages/VueEnsemblePage'

export function App() {
  return (
    <div className="layout">
      <Sidebar />

      <main className="main">
        <Routes>
          <Route path="/" element={<VueEnsemblePage />} />
          <Route path="/carte" element={<CartePage />} />
          <Route path="/signalements" element={<SignalementsPage />} />
          {/* Adresse inconnue : retour à la vue d'ensemble */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}
