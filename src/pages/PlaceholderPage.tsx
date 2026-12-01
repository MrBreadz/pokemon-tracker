export default function PlaceholderPage({ title, version }: { title: string; version: string }) {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-text-2">Cette page arrivera dans la version {version}.</p>
    </section>
  )
}
