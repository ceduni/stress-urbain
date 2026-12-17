// Garde les filtres choisis (période, type de problème, type de lieu, statut)
// pour tout le site : ils restent les mêmes quand on change de page.

import { createContext, useContext, useState, type ReactNode } from 'react'

import { defaultFilters, type Filters } from '../services/api'

type FiltersValue = {
  filters: Filters
  setFilters: (filters: Filters) => void
}

const FiltersContext = createContext<FiltersValue | null>(null)

export function FiltersProvider({ children }: { children: ReactNode }) {
  const [filters, setFilters] = useState<Filters>(defaultFilters)

  return <FiltersContext.Provider value={{ filters, setFilters }}>{children}</FiltersContext.Provider>
}

export function useFilters() {
  const value = useContext(FiltersContext)

  if (!value) {
    throw new Error('useFilters doit être utilisé dans FiltersProvider.')
  }

  return value
}
