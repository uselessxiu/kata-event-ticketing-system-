import { Link, useLocation, useParams } from 'react-router-dom'
import { getBooking } from '../../shared/api/bookings'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useAction } from '../../shared/hooks/useAction'
import { useApi } from '../../shared/hooks/useApi'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { formatDate, formatMoney } from '../../shared/lib/format'
import { BookingActions } from '../components/BookingActions'
import { Tickets } from '../components/Tickets'
import { bookingStatus, refundMessage } from '../lib/booking'

export function BookingDetailPage() {
  const { id = '' } = useParams()
  const { data: booking, error, loading, reload } = useApi(() => getBooking(id), [id])
  const action = useAction()
  const justPaid = (useLocation().state as { justPaid?: boolean } | null)?.justPaid
  usePageTitle(booking?.event?.title ? `Booking: ${booking.event.title}` : 'Booking')

  if (loading && !booking) return <Loading />
  if (!booking) return <ErrorMessage message={error ?? 'Booking not found'} />

  const status = bookingStatus(booking)
  const run = async (work: () => Promise<unknown>) => {
    await action.run(booking.id, work)
    reload()
  }

  const rows: [string, string][] = [
    ['When', booking.event ? formatDate(booking.event.date) : '—'],
    ['Where', booking.event?.location ?? '—'],
    ['Event ID', String(booking.event?.eventNumber ?? '—')],
    ['Tickets', String(booking.quantity)],
    ['Total', formatMoney(booking.totalPrice)],
    ['Booked on', formatDate(booking.createdAt)],
    ['Reference', booking.id],
  ]

  return (
    <>
      <Link to="/bookings" className="link">
        My bookings
      </Link>
      {justPaid && booking.paymentStatus === 'paid' && (
        <p role="status" className="mt-3 max-w-2xl rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
          Payment received. Your tickets are confirmed.
        </p>
      )}
      <article className="card mt-3 max-w-2xl sm:p-7">
        <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${status.style}`}>{status.label}</span>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">
          {booking.event ? (
            <Link to={`/events/${booking.event.id}`} className="hover:underline">
              {booking.event.title}
            </Link>
          ) : (
            'Booking'
          )}
        </h1>
        {booking.event?.status === 'cancelled' && <p className="mt-1 text-red-800">This event has been cancelled.</p>}

        <dl className="mt-5 divide-y divide-zinc-200 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2.5">
              <dt className="text-zinc-600">{label}</dt>
              <dd className="min-w-0 text-right font-medium wrap-anywhere tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <section aria-labelledby="payment" className="mt-5">
          <h2 id="payment" className="font-semibold">
            Payment and refund
          </h2>
          <p className="mt-1 text-zinc-700">{refundMessage(booking)}</p>
          {booking.refund?.reason && <p className="text-sm text-zinc-600">Reason: {booking.refund.reason}</p>}
        </section>

        {(booking.paymentStatus === 'paid' || booking.paymentStatus === 'free') && <Tickets bookingId={booking.id} />}

        <div className="mt-6 grid gap-3">
          <ErrorMessage message={action.error} />
          <BookingActions booking={booking} busy={action.busyId !== null} run={(work) => void run(work)} />
        </div>
      </article>
    </>
  )
}
