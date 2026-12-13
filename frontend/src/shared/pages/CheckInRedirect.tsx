import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

/** Where a ticket's QR code leads: to the check-in screen of whoever scanned it. */
export function CheckInRedirect() {
  const { user } = useAuth()
  const { search } = useLocation()
  const area = user?.role === 'admin' ? '/admin' : user?.role === 'organizer' ? '/organizer' : null
  return <Navigate to={area ? `${area}/check-in${search}` : '/'} replace />
}
