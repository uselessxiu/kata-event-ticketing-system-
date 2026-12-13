import { Route } from 'react-router-dom'
import { BuyerRoute, GuestRoute, ProtectedRoute } from '../shared/auth/ProtectedRoute'
import { ForgotPasswordPage } from '../shared/pages/ForgotPasswordPage'
import { LoginPage } from '../shared/pages/LoginPage'
import { NotFoundPage } from '../shared/pages/NotFoundPage'
import { ResetPasswordPage } from '../shared/pages/ResetPasswordPage'
import { VerifyEmailPage } from '../shared/pages/VerifyEmailPage'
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
    {/* Events are only shown after logging in. */}
    <Route element={<ProtectedRoute />}>
      <Route element={<BuyerRoute />}>
        <Route index element={<EventsPage />} />
        <Route path="events/:id" element={<EventDetailPage />} />
      </Route>
    </Route>

    {/* Reached from the password reset email, logged in or not */}
    <Route path="forgot-password" element={<ForgotPasswordPage />} />
    <Route path="reset-password" element={<ResetPasswordPage />} />

    {/* Only for logged-out visitors. Admins use the same login page. */}
    <Route element={<GuestRoute />}>
      <Route path="login" element={<LoginPage />} />
      <Route path="register" element={<RegisterPage />} />
    </Route>

    <Route element={<ProtectedRoute />}>
      <Route path="verify-email" element={<VerifyEmailPage />} />
    </Route>

    {/* Requires login */}
    <Route element={<ProtectedRoute roles={['customer', 'admin']} />}>
      <Route path="bookings" element={<MyBookingsPage />} />
      <Route path="bookings/:id" element={<BookingDetailPage />} />
      <Route path="bookings/:id/pay" element={<CheckoutPage />} />
      <Route path="payments" element={<PaymentsPage />} />
      <Route path="account" element={<AccountPage />} />
    </Route>

    <Route path="*" element={<NotFoundPage />} />
  </Route>
)
