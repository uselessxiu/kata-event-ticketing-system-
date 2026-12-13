import { Link, useParams } from 'react-router-dom'
import { listAllBookings, listAllEvents } from '../../shared/api/admin'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useApi } from '../../shared/hooks/useApi'
import { formatDate, formatMoney } from '../../shared/lib/format'
import type { AdminBooking } from '../../shared/types/api'
import { PageHeader } from '../components/PageHeader'

const STATUS = { paid: 'Paid', confirmed: 'Awaiting payment', cancelled: 'Cancelled' }

const statusLabel = (b: AdminBooking) => {
  if (b.expired) return 'Expired (not paid)'
  return b.status === 'confirmed' && b.totalPrice === 0 ? 'Confirmed (free)' : STATUS[b.status]
}

export function AttendeesPage({
  loadEvents = listAllEvents,
  loadBookings = listAllBookings,
  back = { to: '/admin/payments', label: 'All payments' },
}: {
  loadEvents?: typeof listAllEvents
  loadBookings?: (eventId: string) => ReturnType<typeof listAllBookings>
  back?: { to: string; label: string }
}) {
  const { id = '' } = useParams()
  const { data, error, loading } = useApi(async () => {
    const [events, bookings] = await Promise.all([loadEvents(), loadBookings(id)])
    return { event: events.find((e) => e.id === id), bookings }
  }, [id])

  const event = data?.event

  return (
    <>
      <p className="mb-3">
        <Link to={back.to} className="link">
          {back.label}
        </Link>
      </p>
      <PageHeader
        title={event?.title ?? 'Attendees'}
        description={event && `${formatDate(event.date)} · ${event.ticketsBooked} coming of ${event.capacity}`}
      />
      <ErrorMessage message={error ?? (data && !event ? 'Event not found' : null)} />
      {loading && <Loading />}
      {data && event && data.bookings.length === 0 && <p className="text-zinc-600">Nobody has booked yet.</p>}
      {data && data.bookings.length > 0 && (
        <div className="card overflow-x-auto p-0" tabIndex={0} role="region" aria-label="Attendee list">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 text-zinc-600">
              <tr>
                {['Name', 'Tickets', 'Amount', 'Status'].map((h) => (
                  <th key={h} scope="col" className="px-4 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200">
              {data.bookings.map((b) => (
                <tr key={b.id}>
                  <th scope="row" className="px-4 py-3 font-medium">
                    {b.userName}
                    <span className="block font-normal text-zinc-600">{b.userEmail}</span>
                    {b.userAccountId && <span className="block font-normal text-zinc-600 tabular-nums">ID {b.userAccountId}</span>}
                  </th>
                  <td className="px-4 py-3 tabular-nums">{b.quantity}</td>
                  <td className="px-4 py-3 tabular-nums">{formatMoney(b.totalPrice)}</td>
                  <td className="px-4 py-3">{statusLabel(b)}
                    {b.checkedIn > 0 && <span className="block text-zinc-600">{b.checkedIn} of {b.quantity} checked in</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
