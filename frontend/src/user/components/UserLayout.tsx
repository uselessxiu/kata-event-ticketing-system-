import { Link } from 'react-router-dom'
import { useAuth } from '../../shared/auth/useAuth'
import { AppShell, type NavItem } from '../../shared/components/AppShell'
import { VerifyEmailNotice } from './VerifyEmailNotice'

export function UserLayout() {
  const { isAuthenticated, isAdmin, hasRole } = useAuth()
  const isOrganizer = hasRole('organizer')

  // Organizers only reach this layout through the links in their emails.
  const nav: NavItem[] = isOrganizer ? [{ to: '/organizer', label: 'My events' }] : []
  if (isAuthenticated && !isOrganizer) nav.push({ to: '/', label: 'Events', end: true }, { to: '/bookings', label: 'My bookings' }, { to: '/payments', label: 'Payments' }, { to: '/account', label: 'Account' })
  if (isAdmin) nav.push({ to: '/admin', label: 'Admin' })

  return (
    <AppShell
      brand="Event Tickets"
      home="/"
      nav={nav}
      notice={<VerifyEmailNotice />}
      guestActions={
        <>
          <Link to="/login" className="btn-secondary">
            Log in
          </Link>
          <Link to="/register" className="btn-primary">
            Sign up
          </Link>
        </>
      }
    />
  )
}
