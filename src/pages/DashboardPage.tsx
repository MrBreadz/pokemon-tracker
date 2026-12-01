import { useAuth } from '../lib/auth'

export default function DashboardPage() {
  const { user } = useAuth()
  const firstName = user?.displayName?.split(' ')[0] ?? ''
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Bonjour {firstName}</h1>
      <p className="mt-2 text-sm text-text-2">
        Le socle de la nouvelle version est en place. Le dashboard arrivera à l’étape 3.4.
      </p>
    </section>
  )
}
