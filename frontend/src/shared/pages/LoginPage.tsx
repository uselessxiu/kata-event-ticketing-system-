import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { AuthCard } from '../components/AuthCard'
import { RoleChoice } from '../components/RoleChoice'
import { ErrorMessage } from '../components/Status'
import { TextField } from '../components/TextField'
import { usePageTitle } from '../hooks/usePageTitle'
import { errorMessage } from '../lib/format'
import type { AccountType } from '../types/api'

/** One login page for users, organizers and admins; GuestRoute sends each to the right place afterwards. */
export function LoginPage() {
  const { login, sessionExpired } = useAuth()
  const { state } = useLocation()
  usePageTitle('Log in')

  const [role, setRole] = useState<AccountType>((state as { role?: AccountType } | null)?.role ?? 'customer')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await login(email, password, role)
    } catch (err) {
      setError(errorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Log in" onSubmit={onSubmit}>
      {sessionExpired && (
        <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Your session ended. Log in again to continue.
        </p>
      )}
      <ErrorMessage message={error} />
      <RoleChoice value={role} onChange={setRole} />
      <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <Link to="/forgot-password" className="link justify-self-start text-sm">
        Forgot password?
      </Link>
      <button className="btn-primary" disabled={submitting}>
        {submitting ? 'Logging in…' : 'Log in'}
      </button>
      <p className="text-sm text-zinc-600">
        No account?{' '}
        <Link to="/register" state={{ ...state, role }} className="link">
          Sign up
        </Link>
      </p>
    </AuthCard>
  )
}
