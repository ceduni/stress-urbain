// Petit indicateur en bas du menu : le site arrive-t-il à joindre le serveur ?

import { useEffect, useState } from 'react'

import { getServerHealth } from '../services/api'

type Status = 'checking' | 'ok' | 'error'

const labels: Record<Status, string> = {
  checking: 'Connexion au serveur…',
  ok: 'Serveur connecté',
  error: 'Serveur injoignable',
}

export function ServerStatus() {
  const [status, setStatus] = useState<Status>('checking')

  useEffect(() => {
    getServerHealth()
      .then(() => setStatus('ok'))
      .catch(() => setStatus('error'))
  }, [])

  return (
    <div className="server-status">
      <span className={`server-dot ${status}`} />
      {labels[status]}
    </div>
  )
}
