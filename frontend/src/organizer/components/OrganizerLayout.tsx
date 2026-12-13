import { useAuth } from '../../shared/auth/useAuth'
import { AppShell } from '../../shared/components/AppShell'
import { VerifyEmailNotice } from '../../user/components/VerifyEmailNotice'

export function OrganizerLayout() {
  const { user } = useAuth()

  return (
    <AppShell
      home="/organizer"
      brand={
        <>
          Event Tickets
          <span className="rounded-md bg-indigo-700 px-2 py-0.5 text-xs font-medium text-white tabular-nums">
            Organizer {user?.accountId}
          </span>
        </>
      }
      nav={[
        { to: '/organizer', label: 'My events', end: true },
        { to: '/organizer/check-in', label: 'Check in' },
        { to: '/organizer/account', label: 'Account' },
      ]}
      notice={<VerifyEmailNotice />}
    />
  )
}
