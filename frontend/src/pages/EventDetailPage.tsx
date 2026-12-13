import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createBooking } from '../api/bookings'
import { getEvent } from '../api/events'
import { useAuth } from '../auth/useAuth'
import { ErrorMessage, Loading } from '../components/Status'
import { useApi } from '../hooks/useApi'
import { errorMessage, formatDate, formatMoney, formatPrice } from '../lib/format'

export function EventDetailPage() {
  const { id = '' } = useParams()
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const { data: event, error, loading } = useApi(() => getEvent(id), [id])

  const [quantity, setQuantity] = useState(1)
  const [bookingError, setBookingError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const book = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setBookingError(null)
    try {
      await createBooking(id, quantity)
      navigate('/bookings')
    } catch (err) {
      setBookingError(errorMessage(err)) // e.g. "Event is sold out"
      setSubmitting(false)
    }
  }

  if (loading) return <Loading />
  if (error || !event) return <ErrorMessage message={error ?? 'Event not found'} />

  return (
    <div className="card">
      <Link to="/">← All events</Link>
      <h1>{event.title}</h1>
      <p className="muted">
        {formatDate(event.date)} · {event.location}
        {event.category && ` · ${event.category}`}
      </p>
      {event.description && <p>{event.description}</p>}
      <p className="price">{formatPrice(event.price)} per ticket</p>

      {isAuthenticated ? (
        <form className="inline-form" onSubmit={book}>
          <label>
            Tickets
            <input
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
          </label>
          <span className="muted">Total {formatMoney(event.price * quantity)}</span>
          <button className="btn" disabled={submitting || quantity < 1}>
            {submitting ? 'Booking…' : 'Book now'}
          </button>
          <ErrorMessage message={bookingError} />
        </form>
      ) : (
        <p>
          <Link to="/login" state={{ from: `/events/${event.id}` }}>
            Log in
          </Link>{' '}
          to book tickets.
        </p>
      )}
    </div>
  )
}
