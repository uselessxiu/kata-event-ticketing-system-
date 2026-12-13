import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelBooking, listMyBookings } from '../api/bookings'
import { listEvents } from '../api/events'
import { payForBooking } from '../api/payments'
import { ErrorMessage, Loading } from '../components/Status'
import { useApi } from '../hooks/useApi'
import { TEST_PAYMENT_TOKEN } from '../lib/config'
import { errorMessage, formatDate, formatMoney } from '../lib/format'
import type { Booking } from '../types/api'

const STATUS_LABEL: Record<Booking['status'], string> = {
  confirmed: 'Awaiting payment',
  paid: 'Paid',
  cancelled: 'Cancelled',
}

export function MyBookingsPage() {
  const { data, error, loading, reload } = useApi(
    // Bookings only carry an event id, so fetch events too and join them here.
    async () => {
      const [bookings, events] = await Promise.all([listMyBookings(), listEvents()])
      return { bookings, eventsById: new Map(events.map((e) => [e.id, e])) }
    },
    [],
  )

  const [busyId, setBusyId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const run = async (bookingId: string, action: () => Promise<unknown>) => {
    setBusyId(bookingId)
    setActionError(null)
    try {
      await action()
      reload()
    } catch (err) {
      setActionError(errorMessage(err)) // e.g. "Payment was declined"
    } finally {
      setBusyId(null)
    }
  }

  if (loading && !data) return <Loading />

  return (
    <>
      <h1>My bookings</h1>
      <ErrorMessage message={error ?? actionError} />
      {data?.bookings.length === 0 && (
        <p className="muted">
          You have no bookings yet. <Link to="/">Browse events</Link>
        </p>
      )}

      <div className="list">
        {data?.bookings.map((booking) => {
          const event = data.eventsById.get(booking.eventId)
          const busy = busyId === booking.id
          return (
            <div key={booking.id} className="card booking">
              <div>
                <h2>{event ? <Link to={`/events/${event.id}`}>{event.title}</Link> : 'Event'}</h2>
                {event && (
                  <p className="muted">
                    {formatDate(event.date)} · {event.location}
                  </p>
                )}
                <p>
                  {booking.quantity} × ticket · {formatMoney(booking.totalPrice)}
                </p>
                <span className={`badge badge-${booking.status}`}>{STATUS_LABEL[booking.status]}</span>
              </div>
              <div className="actions">
                {booking.status === 'confirmed' && (
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => run(booking.id, () => payForBooking(booking.id, TEST_PAYMENT_TOKEN))}
                  >
                    Pay (test card)
                  </button>
                )}
                {booking.status !== 'cancelled' && (
                  <button
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      const refundNote = booking.status === 'paid' ? ' Your payment will be refunded.' : ''
                      if (window.confirm(`Cancel this booking?${refundNote}`)) {
                        void run(booking.id, () => cancelBooking(booking.id))
                      }
                    }}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
