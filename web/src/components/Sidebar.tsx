// Menu à gauche, présent sur toutes les pages.
// La page en cours est mise en évidence automatiquement par NavLink.

import { Flag, LayoutGrid, List, LogOut, Map, MapPin } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { useAuth } from './AuthContext'
import { ServerStatus } from './ServerStatus'

const links = [
  { to: '/', label: 'Vue d’ensemble', Icon: LayoutGrid },
  { to: '/carte', label: 'Carte', Icon: Map },
  { to: '/signalements', label: 'Signalements', Icon: List },
  { to: '/priorites', label: 'Priorités', Icon: Flag },
]

export function Sidebar() {
  const { user, logout } = useAuth()

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-logo">
          <MapPin size={20} color="#0E1B3C" strokeWidth={2.6} />
        </div>
        <div>
          <div className="brand-name">CivAlert</div>
          <div className="brand-sub">ESPACE URBANISTE</div>
        </div>
      </div>

      <nav className="nav">
        {links.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
          >
            <Icon size={20} strokeWidth={2} />
            {label}
          </NavLink>
        ))}
      </nav>

      <ServerStatus />

      {/* Urbaniste connecté et bouton de déconnexion */}
      <div className="sidebar-user">
        <div className="sidebar-avatar">{user?.fullName.charAt(0).toUpperCase()}</div>
        <div className="sidebar-user-name">{user?.fullName}</div>
        <button type="button" className="logout-button" onClick={() => void logout()} title="Se déconnecter">
          <LogOut size={18} />
        </button>
      </div>
    </aside>
  )
}
