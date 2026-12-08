// Appels au serveur pour la recherche d'adresses et de lieux (étape Lieu du signalement)

import { apiRequest } from './authApi'

// Une proposition est soit une adresse (numéro et rue), soit un lieu nommé
// comme "CEPSUM" ou "Université de Montréal", avec son type dans detail.
export type AddressSuggestion = {
  id: string
  kind: 'address' | 'place'
  label: string
  detail: string | null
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
