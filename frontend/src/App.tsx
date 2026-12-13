import { Route, Routes } from 'react-router-dom'
import { adminRoutes } from './admin/routes'
import { organizerRoutes } from './organizer/routes'
import { ProtectedRoute } from './shared/auth/ProtectedRoute'
import { CheckInRedirect } from './shared/pages/CheckInRedirect'
import { userRoutes } from './user/routes'

export default function App() {
  return (
    <Routes>
      {adminRoutes}
      {organizerRoutes}
      <Route element={<ProtectedRoute />}>
        <Route path="check-in" element={<CheckInRedirect />} />
      </Route>
      {userRoutes}
    </Routes>
  )
}
