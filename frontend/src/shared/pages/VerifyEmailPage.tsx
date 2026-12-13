import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { verifyEmail } from '../api/auth'
import { useAuth } from '../auth/useAuth'
import { AuthCard } from '../components/AuthCard'
import { ErrorMessage } from '../components/Status'
import { useAction } from '../hooks/useAction'
import { usePageTitle } from '../hooks/usePageTitle'

/** A button rather than confirming on load, so mail scanners that open links don't use them up. */
export function VerifyEmailPage() {
  usePageTitle('Confirm your email')
  const token = useSearchParams()[0].get('token') ?? ''
  const { user, updateUser } = useAuth()
  const action = useAction()
  const [done, setDone] = useState(false)
  const isOrganizer = user?.role === 'organizer'

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    await action.run('verify', async () => {
      const verified = await verifyEmail(token)
      if (user?.id === verified.id) updateUser(verified)
      setDone(true)
    })
  }

  return (
    <AuthCard title="Confirm your email" onSubmit={onSubmit}>
      {done ? (
        <p role="status">Your email address is confirmed. You can {isOrganizer ? 'publish events' : 'book tickets'} now.</p>
      ) : (
        <>
          <ErrorMessage message={token ? action.error : 'This link is incomplete. Open it from your email again.'} />
          <button className="btn-primary" disabled={!token || action.busyId !== null}>
            Confirm my email
          </button>
        </>
      )}
      <Link to="/" className="link justify-self-start text-sm">
        {isOrganizer ? 'My events' : 'Browse events'}
      </Link>
    </AuthCard>
  )
}
