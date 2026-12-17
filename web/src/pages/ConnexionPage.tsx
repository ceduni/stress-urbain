// Page de connexion du site des urbanistes.
// Elle s'affiche à la place du site tant que personne n'est connecté.

import { useState, type FormEvent } from 'react'
import { MapPin } from 'lucide-react'

import { useAuth } from '../components/AuthContext'
import { ApiError } from '../services/api'

export function ConnexionPage() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setErrorMessage('')
    setIsSubmitting(true)

    try {
      await login(email.trim(), password)
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Erreur inattendue.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="brand login-brand">
          <div className="brand-logo">
            <MapPin size={20} color="#0E1B3C" strokeWidth={2.6} />
          </div>
          <div>
            <div className="brand-name">CivAlert</div>
            <div className="brand-sub">ESPACE URBANISTE</div>
          </div>
        </div>

        <h1 className="login-title">Connexion</h1>
        <p className="login-subtitle">Accès réservé aux urbanistes.</p>

        <label className="field">
          Adresse courriel
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <label className="field">
          Mot de passe
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>

        {errorMessage && <p className="login-error">{errorMessage}</p>}

        <button type="submit" className="login-button" disabled={isSubmitting}>
          {isSubmitting ? 'Connexion…' : 'Se connecter'}
        </button>
      </form>
    </div>
  )
}
