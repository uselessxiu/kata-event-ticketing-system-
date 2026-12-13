import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { resetPassword } from '../api/auth'
import { clearSession } from '../auth/storage'
import { AuthCard } from '../components/AuthCard'
import { ErrorMessage } from '../components/Status'
import { TextField } from '../components/TextField'
import { useAction } from '../hooks/useAction'
import { usePageTitle } from '../hooks/usePageTitle'

const MIN_PASSWORD_LENGTH = 8 // mirrors the backend rule

export function ResetPasswordPage() {
  usePageTitle('Choose a new password')
  const token = useSearchParams()[0].get('token') ?? ''
  const action = useAction()
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await action.run('reset', async () => {
      await resetPassword(token, password)
      clearSession() // the server has ended every session
      setDone(true)
    })
  }

  return (
    <AuthCard title="Choose a new password" onSubmit={onSubmit}>
      {done ? (
        <>
          <p role="status">Password changed. You have been logged out everywhere.</p>
          {/* A full page load, so nothing from the old session stays in memory. */}
          <a href="/login" className="btn-primary">
            Log in
          </a>
        </>
      ) : (
        <>
          <ErrorMessage message={token ? action.error : 'This link is incomplete. Open it from your email again.'} />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="btn-primary" disabled={!token || action.busyId !== null}>
            Set password
          </button>
          <Link to="/forgot-password" className="link justify-self-start text-sm">
            Ask for a new link
          </Link>
        </>
      )}
    </AuthCard>
  )
}
