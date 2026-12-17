// Barre de filtres en haut des pages : période, type de problème, type de lieu et statut.
// Les choix sont gardés dans FiltersContext et s'appliquent à toutes les pages.

import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'

import { defaultFilters, getFilterOptions, type FilterOption, type Filters } from '../services/api'
import { useFilters } from './FiltersContext'

const periodOptions: { value: Filters['periode']; label: string }[] = [
  { value: 'tout', label: 'Depuis le début' },
  { value: '7j', label: '7 derniers jours' },
  { value: '30j', label: '30 derniers jours' },
  { value: '3m', label: '3 derniers mois' },
  { value: '12m', label: '12 derniers mois' },
]

const statusOptions: { value: Filters['statut']; label: string }[] = [
  { value: 'tous', label: 'Tous les statuts' },
  { value: 'ouvert', label: 'Ouverts (nouveaux et en cours)' },
  { value: 'new', label: 'Nouveaux' },
  { value: 'in_progress', label: 'En cours' },
  { value: 'resolved', label: 'Résolus' },
  { value: 'rejected', label: 'Refusés' },
]

// Les listes de types ne changent pas : on les charge une seule fois pour tout le site
let cachedOptions: Promise<{ categories: FilterOption[]; zones: FilterOption[] }> | null = null

type Props = {
  // La page Priorités ne montre que les problèmes ouverts : on y cache le filtre de statut
  hideStatus?: boolean
}

export function FilterBar({ hideStatus = false }: Props) {
  const { filters, setFilters } = useFilters()
  const [categories, setCategories] = useState<FilterOption[]>([])
  const [zones, setZones] = useState<FilterOption[]>([])

  useEffect(() => {
    cachedOptions ??= getFilterOptions()
    cachedOptions
      .then((options) => {
        setCategories(options.categories)
        setZones(options.zones)
      })
      .catch(() => {
        cachedOptions = null
      })
  }, [])

  function update<Key extends keyof Filters>(key: Key, value: Filters[Key]) {
    setFilters({ ...filters, [key]: value })
  }

  const isFiltered =
    filters.periode !== 'tout' ||
    filters.categorie !== '' ||
    filters.zone !== '' ||
    (!hideStatus && filters.statut !== 'tous')

  return (
    <div className="filter-bar">
      <select
        aria-label="Période"
        value={filters.periode}
        onChange={(event) => update('periode', event.target.value as Filters['periode'])}
      >
        {periodOptions.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>

      <select
        aria-label="Type de problème"
        value={filters.categorie}
        onChange={(event) => update('categorie', event.target.value)}
      >
        <option value="">Tous les problèmes</option>
        {categories.map((category) => (
          <option key={category.code} value={category.code}>
            {category.name}
          </option>
        ))}
      </select>

      <select aria-label="Type de lieu" value={filters.zone} onChange={(event) => update('zone', event.target.value)}>
        <option value="">Tous les lieux</option>
        {zones.map((zone) => (
          <option key={zone.code} value={zone.code}>
            {zone.name}
          </option>
        ))}
      </select>

      {!hideStatus && (
        <select
          aria-label="Statut"
          value={filters.statut}
          onChange={(event) => update('statut', event.target.value as Filters['statut'])}
        >
          {statusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}

      {isFiltered && (
        <button
          type="button"
          className="filter-reset"
          onClick={() => setFilters(hideStatus ? { ...defaultFilters, statut: filters.statut } : defaultFilters)}
        >
          <RotateCcw size={15} />
          Effacer les filtres
        </button>
      )}
    </div>
  )
}
