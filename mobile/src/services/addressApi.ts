// Appels au serveur pour la recherche d'adresses (étape 1 du signalement)

import { apiRequest } from './authApi'

export type AddressSuggestion = {
  id: string
  label: string
  latitude: number
  longitude: number
}

type AddressSearchResponse = {
  query: string
  suggestions: AddressSuggestion[]
}

// Demande au serveur les 6 adresses qui ressemblent le plus au texte tapé.
// signal permet d'annuler la requête si la personne continue d'écrire.
export function searchAddresses(query: string, signal?: AbortSignal) {
  const parameters = new URLSearchParams({ q: query, limit: '6' })

  return apiRequest<AddressSearchResponse>(
    `/api/addresses/search?${parameters.toString()}`,
    { signal },
  )
}
