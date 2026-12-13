import { Route } from 'react-router-dom'
import { ProtectedRoute } from '../shared/auth/ProtectedRoute'
import { NotFoundPage } from '../shared/pages/NotFoundPage'
import { AdminLayout } from './components/AdminLayout'
import { DashboardPage } from './pages/DashboardPage'

// The role check here only hides the screens; the backend enforces admin access on every request.
/** Admin area, mounted at "/admin". */
export const adminRoutes = (
  <Route path="admin" element={<ProtectedRoute roles={['admin']} />}>
    <Route element={<AdminLayout />}>
      <Route index element={<DashboardPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Route>
)
