import { Link } from 'react-router-dom'
import { cancelBooking } from '../../shared/api/bookings'
import { canPay } from '../lib/booking'
import type { BookingDetails } from '../../shared/types/api'

interface Props {
  booking: BookingDetails
  busy: boolean
  run: (action: () => Promise<unknown>) => void
}

/** Pay and cancel buttons, shown only when the action is actually possible. */
export function BookingActions({ booking, busy, run }: Props) {
  const title = booking.event?.title ?? 'this event'

  const cancel = () => {
    const refundNote = booking.paymentStatus === 'paid' ? ' Your payment will be refunded.' : ''
    if (window.confirm(`Cancel your booking for ${title}?${refundNote}`)) run(() => cancelBooking(booking.id))
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canPay(booking) && (
        <Link to={`/bookings/${booking.id}/pay`} className="btn-primary" aria-label={`Pay for ${title}`}>
          Pay now
        </Link>
      )}
      {booking.canCancel && (
        <button type="button" className="btn-danger" disabled={busy} aria-label={`Cancel booking for ${title}`} onClick={cancel}>
          Cancel booking
        </button>
      )}
    </div>
  )
}
