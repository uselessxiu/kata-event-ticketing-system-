import { useAuth } from '../../shared/auth/useAuth'
import { usePageTitle } from '../../shared/hooks/usePageTitle'

export function DashboardPage() {
  const { user } = useAuth()
  usePageTitle('Admin dashboard')

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Admin dashboard</h1>
      <p className="mt-1 text-zinc-600">Signed in as {user?.email}</p>
      <div className="card mt-6">
        <p className="text-zinc-700">Event management and refunds are not built yet.</p>
      </div>
    </>
  )
}
