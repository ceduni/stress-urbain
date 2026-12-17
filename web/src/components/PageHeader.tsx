// En-tête commun aux pages : un titre, une phrase d'explication,
// et en dessous ce qu'on lui donne (par exemple la barre de filtres)

import type { ReactNode } from 'react'

type Props = {
  title: string
  subtitle: string
  children?: ReactNode
}

export function PageHeader({ title, subtitle, children }: Props) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      <p>{subtitle}</p>
      {children}
    </header>
  )
}
