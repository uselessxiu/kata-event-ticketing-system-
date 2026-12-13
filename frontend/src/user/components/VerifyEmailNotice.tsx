import { useEffect, useState } from 'react'
import { getProfile, resendVerification } from '../../shared/api/auth'
import { useAuth } from '../../shared/auth/useAuth'
import { useAction } from '../../shared/hooks/useAction'

export function VerifyEmailNotice() {
  const { user, updateUser } = useAuth()
  const action = useAction()
  const [sent, setSent] = useState<string | null>(null)
  const pending = user?.emailVerified === false

  // It may have been confirmed on another device since this session was saved.
  useEffect(() => {
    if (!pending) return
    getProfile()
      .then((fresh) => fresh.emailVerified && updateUser(fresh))
      .catch(() => {})
  }, [pending, updateUser])

  if (!pending) return null

  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <p role="status" className="min-w-0 flex-1">
        {action.error ?? sent ?? `Confirm your email to ${user.role === 'organizer' ? 'publish events' : 'book tickets'}. We sent a link to ${user.email}.`}
      </p>
      <button
        type="button"
        className="btn-secondary"
        disabled={action.busyId !== null}
        onClick={() => void action.run('resend', async () => setSent((await resendVerification()).message))}
      >
        Send again
      </button>
    </div>
  )
}
