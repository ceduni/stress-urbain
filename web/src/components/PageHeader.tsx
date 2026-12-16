// En-tête commun aux pages : un titre et une phrase d'explication
type Props = {
  title: string
  subtitle: string
}

export function PageHeader({ title, subtitle }: Props) {
  return (
    <header className="page-header">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </header>
  )
}
