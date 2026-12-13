import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { resendVerification, verifyEmail } from '../api/auth'
import { useAuth } from '../auth/useAuth'
import { AuthCard } from '../components/AuthCard'
import { ErrorMessage } from '../components/Status'
import { TextField } from '../components/TextField'
import { useAction } from '../hooks/useAction'
import { usePageTitle } from '../hooks/usePageTitle'

/** Where a new account types in the code it was emailed. */
export function VerifyEmailPage() {
  usePageTitle('Confirm your email')
  const { user, updateUser } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from
  const action = useAction()
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)

  const isOrganizer = user?.role === 'organizer'
  const next = from ?? (isOrganizer ? '/organizer' : '/')
  const done = user?.emailVerified !== false

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSent(false)
    await action.run('verify', async () => updateUser(await verifyEmail(code)))
  }

  const resend = async () => {
    setSent(false)
    await action.run('resend', async () => {
      await resendVerification()
      setCode('')
      setSent(true)
    })
  }

  if (done) {
    return (
      <AuthCard title="Email confirmed" onSubmit={(e) => e.preventDefault()}>
        <p role="status">You can {isOrganizer ? 'publish events' : 'book tickets'} now.</p>
        <Link to={next} className="btn-primary">
          Continue
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Confirm your email" onSubmit={onSubmit}>
      <p className="text-sm text-zinc-600">
        Enter the 6-digit code we sent to <strong className="font-medium text-zinc-900">{user?.email}</strong>. It works
        for 10 minutes.
      </p>
      <ErrorMessage message={action.error} />
      {sent && (
        <p role="status" className="rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
          A new code is on its way.
        </p>
      )}
      <TextField
        label="Confirmation code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
      />
      <button className="btn-primary" disabled={action.busyId !== null}>
        Confirm
      </button>
      <button type="button" className="btn-secondary" disabled={action.busyId !== null} onClick={resend}>
        Send a new code
      </button>
      <Link to={next} className="link justify-self-start text-sm">
        Do this later
      </Link>
    </AuthCard>
  )
}
