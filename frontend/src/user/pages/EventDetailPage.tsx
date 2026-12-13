import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createBooking } from '../../shared/api/bookings'
import { getEvent } from '../../shared/api/events'
import { useAuth } from '../../shared/auth/useAuth'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { TextField } from '../../shared/components/TextField'
import { useApi } from '../../shared/hooks/useApi'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { seatsLabel } from '../lib/seats'
import { errorMessage, formatDate, formatMoney, formatPrice, isPast } from '../../shared/lib/format'

export function EventDetailPage() {
  const { id = '' } = useParams()
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const { data: event, error, loading } = useApi(() => getEvent(id), [id])
  usePageTitle(event?.title ?? 'Event')

  // Kept as text so the field can be cleared and retyped.
  const [quantity, setQuantity] = useState('1')
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (loading) return <Loading />
  if (error || !event) return <ErrorMessage message={error ?? 'Event not found'} />

  const count = Number(quantity)
  const remaining = event.ticketsRemaining ?? event.capacity
  const started = isPast(event.date)
  const valid = Number.isInteger(count) && count >= 1 && count <= remaining

  const book = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    setSubmitting(true)
    setBookingError(null)
    try {
      const booking = await createBooking(id, count)
      // Free tickets have nothing to check out.
      navigate(booking.totalPrice > 0 ? `/bookings/${booking.id}/pay` : `/bookings/${booking.id}`)
    } catch (err) {
      setBookingError(errorMessage(err)) // e.g. "Event is sold out"
      setSubmitting(false)
    }
  }

  return (
    <>
      <Link to="/" className="link">
        All events
      </Link>
      <article className="card mt-3 sm:p-7">
        <h1 className="text-2xl font-semibold tracking-tight">{event.title}</h1>
        <p className="mt-2 text-zinc-600">
          {formatDate(event.date)} · {event.location}
          {event.category && ` · ${event.category}`}
          {` · Event ID ${event.eventNumber} · Code ${event.code}`}
        </p>
        {event.description && <p className="mt-4 max-w-[70ch]">{event.description}</p>}
        <p className="mt-4 font-medium tabular-nums">{formatPrice(event.price)} per ticket</p>
        <p className="mt-1 text-sm text-zinc-600">{seatsLabel(remaining)}</p>

        {event.status === 'cancelled' ? (
          <p className="mt-6 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
            This event has been cancelled. Tickets are no longer available.
          </p>
        ) : started ? (
          <p className="mt-6 text-zinc-700">This event has already started, so booking is closed.</p>
        ) : remaining === 0 ? (
          <p className="mt-6 font-medium">Sold out.</p>
        ) : isAuthenticated ? (
          <form className="mt-6 grid max-w-xs gap-3" onSubmit={book} noValidate>
            <TextField
              label="Tickets"
              type="number"
              inputMode="numeric"
              min="1"
              max={remaining}
              value={quantity}
              error={valid ? null : `Enter a whole number from 1 to ${remaining}.`}
              onChange={(e) => setQuantity(e.target.value)}
            />
            <p className="text-zinc-700 tabular-nums">Total {valid ? formatMoney(event.price * count) : '—'}</p>
            <button className="btn-primary" disabled={submitting || !valid}>
              {submitting ? 'Booking…' : 'Book now'}
            </button>
            <ErrorMessage message={bookingError} />
          </form>
        ) : (
          <p className="mt-6">
            <Link to="/login" state={{ from: `/events/${event.id}` }} className="link">
              Log in
            </Link>{' '}
            to book tickets.
          </p>
        )}
      </article>
    </>
  )
}
