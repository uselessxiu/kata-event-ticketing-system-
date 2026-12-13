import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelBooking, listMyBookings } from '../../shared/api/bookings'
import { getEvent } from '../../shared/api/events'
import { payForBooking } from '../../shared/api/payments'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useApi } from '../../shared/hooks/useApi'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { TEST_PAYMENT_TOKEN } from '../../shared/lib/config'
import { errorMessage, formatDate, formatMoney } from '../../shared/lib/format'
import type { Booking } from '../../shared/types/api'

const BADGE: Record<Booking['status'], string> = {
  confirmed: 'bg-amber-100 text-amber-900',
  paid: 'bg-green-100 text-green-900',
  cancelled: 'bg-zinc-100 text-zinc-700',
}

const STATUS_LABEL: Record<Booking['status'], string> = {
  confirmed: 'Awaiting payment',
  paid: 'Paid',
  cancelled: 'Cancelled',
}

export function MyBookingsPage() {
  usePageTitle('My bookings')
  const { data, error, loading, reload } = useApi(
    // Bookings only carry an event id, so fetch events too and join them here.
    async () => {
      const bookings = await listMyBookings()
      // Fetched one by one because cancelled events are no longer in the public list.
      const ids = [...new Set(bookings.map((b) => b.eventId))]
      const events = await Promise.all(ids.map((id) => getEvent(id).catch(() => null)))
      return { bookings, eventsById: new Map(events.flatMap((e) => (e ? [[e.id, e] as const] : []))) }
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
      <h1 className="text-2xl font-semibold tracking-tight">My bookings</h1>
      <div className="mt-4 grid gap-3">
        <ErrorMessage message={error ?? actionError} />
        {data?.bookings.length === 0 && (
          <p className="text-zinc-600">
            You have no bookings yet.{' '}
            <Link to="/" className="link">
              Browse events
            </Link>
          </p>
        )}

        <ul className="grid gap-3">
          {data?.bookings.map((booking) => {
            const event = data.eventsById.get(booking.eventId)
            const busy = busyId === booking.id
            const title = event?.title ?? 'Event'
            return (
              <li key={booking.id} className="card flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h2 className="font-semibold">
                    {event ? (
                      <Link to={`/events/${event.id}`} className="link">
                        {title}
                      </Link>
                    ) : (
                      title
                    )}
                  </h2>
                  {event && (
                    <p className="mt-1 text-sm text-zinc-600">
                      {formatDate(event.date)} · {event.location}
                      {event.status === 'cancelled' && ' · Event cancelled'}
                    </p>
                  )}
                  <p className="mt-1 text-sm tabular-nums">
                    {booking.quantity} × ticket · {formatMoney(booking.totalPrice)}
                  </p>
                  <span className={`mt-2 inline-block rounded-full px-2.5 py-1 text-xs font-medium ${BADGE[booking.status]}`}>
                    {STATUS_LABEL[booking.status]}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {booking.status === 'confirmed' && (
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busy}
                      aria-label={`Pay with test card for ${title}`}
                      onClick={() => run(booking.id, () => payForBooking(booking.id, TEST_PAYMENT_TOKEN))}
                    >
                      Pay (test card)
                    </button>
                  )}
                  {booking.status !== 'cancelled' && (
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busy}
                      aria-label={`Cancel booking for ${title}`}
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
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
