import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getProfile } from '../../shared/api/auth'
import { useAuth } from '../../shared/auth/useAuth'

export function VerifyEmailNotice() {
  const { user, updateUser } = useAuth()
  const { pathname } = useLocation()
  const pending = user?.emailVerified === false

  // It may have been confirmed on another device since this session was saved.
  useEffect(() => {
    if (!pending) return
    getProfile()
      .then((fresh) => fresh.emailVerified && updateUser(fresh))
      .catch(() => {})
  }, [pending, updateUser])

  if (!pending || pathname === '/verify-email') return null

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <p role="status" className="min-w-0 flex-1">
        Confirm your email to {user.role === 'organizer' ? 'publish events' : 'book tickets'}.
      </p>
      <Link to="/verify-email" className="btn-secondary">
        Enter code
      </Link>
    </div>
  )
}
