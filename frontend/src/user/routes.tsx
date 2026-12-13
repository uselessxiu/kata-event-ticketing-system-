import { Route } from 'react-router-dom'
import { GuestRoute, ProtectedRoute } from '../shared/auth/ProtectedRoute'
import { LoginPage } from '../shared/pages/LoginPage'
import { NotFoundPage } from '../shared/pages/NotFoundPage'
import { UserLayout } from './components/UserLayout'
import { AccountPage } from './pages/AccountPage'
import { BookingDetailPage } from './pages/BookingDetailPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { EventDetailPage } from './pages/EventDetailPage'
import { EventsPage } from './pages/EventsPage'
import { MyBookingsPage } from './pages/MyBookingsPage'
import { PaymentsPage } from './pages/PaymentsPage'
import { RegisterPage } from './pages/RegisterPage'

/** Customer-facing area, mounted at "/". */
export const userRoutes = (
  <Route element={<UserLayout />}>
    {/* Public */}
    <Route index element={<EventsPage />} />
    <Route path="events/:id" element={<EventDetailPage />} />

    {/* Only for logged-out visitors. Admins use the same login page. */}
    <Route element={<GuestRoute />}>
      <Route path="login" element={<LoginPage />} />
      <Route path="register" element={<RegisterPage />} />
    </Route>

    {/* Requires login */}
    <Route element={<ProtectedRoute />}>
      <Route path="bookings" element={<MyBookingsPage />} />
      <Route path="bookings/:id" element={<BookingDetailPage />} />
      <Route path="bookings/:id/pay" element={<CheckoutPage />} />
      <Route path="payments" element={<PaymentsPage />} />
      <Route path="account" element={<AccountPage />} />
    </Route>

    <Route path="*" element={<NotFoundPage />} />
  </Route>
)
