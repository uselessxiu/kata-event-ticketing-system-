import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { UserRole } from '../types/api'
import { useAuth } from './useAuth'

/** Renders child routes only for logged-in users (optionally with one of the given roles). */
export function ProtectedRoute({ roles }: { roles?: UserRole[] }) {
  const { user } = useAuth()
  const location = useLocation()

  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />
  return <Outlet />
}

/**
 * For login/register: logged-in users are sent on instead. This is the only post-login redirect.
 * The destination is the page they were trying to reach (set by ProtectedRoute), otherwise the
 * home page of their role.
 */
export function GuestRoute() {
  const { user, isAdmin } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from
  return user ? <Navigate to={from ?? (isAdmin ? '/admin' : '/')} replace /> : <Outlet />
}
