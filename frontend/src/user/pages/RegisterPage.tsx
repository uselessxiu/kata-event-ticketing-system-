import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../shared/auth/useAuth'
import { AuthCard } from '../../shared/components/AuthCard'
import { ErrorMessage } from '../../shared/components/Status'
import { TextField } from '../../shared/components/TextField'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { errorMessage } from '../../shared/lib/format'

const MIN_PASSWORD_LENGTH = 8 // mirrors the backend rule

export function RegisterPage() {
  const { register } = useAuth()
  const { state } = useLocation()
  usePageTitle('Create an account')

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`)
      return
    }
    setPasswordError(null)
    setSubmitting(true)
    try {
      await register({ name, email, password })
    } catch (err) {
      setError(errorMessage(err))
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Create an account" onSubmit={onSubmit}>
      <ErrorMessage message={error} />
      <TextField label="Name" autoComplete="name" required value={name} onChange={(e) => setName(e.target.value)} />
      <TextField label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <TextField
        label="Password"
        type="password"
        autoComplete="new-password"
        required
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        error={passwordError}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button className="btn-primary" disabled={submitting}>
        {submitting ? 'Creating account…' : 'Sign up'}
      </button>
      <p className="text-sm text-zinc-600">
        Already registered?{' '}
        <Link to="/login" state={state} className="link">
          Log in
        </Link>
      </p>
    </AuthCard>
  )
}
