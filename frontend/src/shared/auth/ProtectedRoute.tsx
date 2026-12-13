import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { UserRole } from '../types/api'
import { useAuth } from './useAuth'

/** Renders child routes only for logged-in users (optionally with one of the given roles). */
export function ProtectedRoute({ roles }: { roles?: UserRole[] }) {
  const { user } = useAuth()
  const location = useLocation()

  // Opening the site itself is not "trying to reach a page": after logging in, each role goes to its own home.
  const from = location.pathname === '/' ? undefined : location.pathname + location.search
  if (!user) return <Navigate to="/login" replace state={{ from }} />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
  return <Outlet />
}

/** Pages for buying tickets. Organizers sell them, so they are sent to their own events. */
export function BuyerRoute() {
  const { user } = useAuth()
  return user?.role === 'organizer' ? <Navigate to="/organizer" replace /> : <Outlet />
}

/**
 * For login/register: logged-in users are sent on instead. This is the only post-login redirect.
 * The destination is the page they were trying to reach (set by ProtectedRoute), otherwise the
 * home page of their role.
 */
export function GuestRoute() {
  const { user } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from
  const home = user?.role === 'admin' ? '/admin' : user?.role === 'organizer' ? '/organizer' : '/'
  if (!user) return <Outlet />
  // A new account confirms its email first, then carries on to where it was going.
  if (user.emailVerified === false) return <Navigate to="/verify-email" replace state={{ from: from ?? home }} />
  return <Navigate to={from ?? home} replace />
}
