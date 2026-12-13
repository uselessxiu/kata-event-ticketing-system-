import { Route } from 'react-router-dom'
import { AttendeesPage } from '../admin/pages/AttendeesPage'
import { CheckInPage } from '../admin/pages/CheckInPage'
import { EditEventPage, NewEventPage } from '../admin/pages/EventFormPage'
import { EventsPage } from '../admin/pages/EventsPage'
import { checkInMyEvent, listMyEventBookings, listMyEvents } from '../shared/api/organizer'
import { ProtectedRoute } from '../shared/auth/ProtectedRoute'
import { NotFoundPage } from '../shared/pages/NotFoundPage'
import { AccountPage } from '../user/pages/AccountPage'
import { OrganizerLayout } from './components/OrganizerLayout'

// The event screens are the admin's, given the organizer's own data. The backend enforces ownership.
/** Organizer area, mounted at "/organizer". */
export const organizerRoutes = (
  <Route path="organizer" element={<ProtectedRoute roles={['organizer']} />}>
    <Route element={<OrganizerLayout />}>
      <Route index element={<EventsPage organizer load={listMyEvents} />} />
      <Route path="events/new" element={<NewEventPage back="/organizer" />} />
      <Route path="events/:id/edit" element={<EditEventPage back="/organizer" load={listMyEvents} />} />
      <Route
        path="events/:id/attendees"
        element={
          <AttendeesPage loadEvents={listMyEvents} loadBookings={listMyEventBookings} back={{ to: '/organizer', label: 'My events' }} />
        }
      />
      <Route path="check-in" element={<CheckInPage send={checkInMyEvent} />} />
      <Route path="account" element={<AccountPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </Route>
)
