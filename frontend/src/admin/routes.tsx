import { Route } from 'react-router-dom'
import { ProtectedRoute } from '../shared/auth/ProtectedRoute'
import { NotFoundPage } from '../shared/pages/NotFoundPage'
import { AdminLayout } from './components/AdminLayout'
import { AttendeesPage } from './pages/AttendeesPage'
import { CheckInPage } from './pages/CheckInPage'
import { EditEventPage, NewEventPage } from './pages/EventFormPage'
import { EventsPage } from './pages/EventsPage'
import { OverviewPage } from './pages/OverviewPage'
import { PaymentsPage } from './pages/PaymentsPage'
import { RefundsPage } from './pages/RefundsPage'

// The role check here only hides the screens; the backend enforces admin access on every request.
/** Admin area, mounted at "/admin". */
export const adminRoutes = (
  <Route path="admin" element={<ProtectedRoute roles={['admin']} />}>
    <Route element={<AdminLayout />}>
      <Route index element={<OverviewPage />} />
      <Route path="events" element={<EventsPage />} />
      <Route path="events/new" element={<NewEventPage />} />
      <Route path="events/:id/edit" element={<EditEventPage />} />
      <Route path="payments" element={<PaymentsPage />} />
      <Route path="payments/:id" element={<AttendeesPage />} />
      <Route path="refunds" element={<RefundsPage />} />
      <Route path="check-in" element={<CheckInPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Route>
)
