import { cancelBooking } from '../../shared/api/bookings'
import { payForBooking } from '../../shared/api/payments'
import { TEST_PAYMENT_TOKEN } from '../../shared/lib/config'
import { isPast } from '../../shared/lib/format'
import type { BookingDetails } from '../../shared/types/api'

interface Props {
  booking: BookingDetails
  busy: boolean
  run: (action: () => Promise<unknown>) => void
}

/** Pay and cancel buttons, shown only when the action is actually possible. */
export function BookingActions({ booking, busy, run }: Props) {
  const title = booking.event?.title ?? 'this event'
  const open = booking.event && booking.event.status !== 'cancelled' && !isPast(booking.event.date)

  const cancel = () => {
    const refundNote = booking.paymentStatus === 'paid' ? ' Your payment will be refunded.' : ''
    if (window.confirm(`Cancel your booking for ${title}?${refundNote}`)) run(() => cancelBooking(booking.id))
  }

  return (
    <div className="flex flex-wrap gap-2">
      {open && booking.status === 'confirmed' && (
        <button
          type="button"
          className="btn-primary"
          disabled={busy}
          aria-label={`Pay with test card for ${title}`}
          onClick={() => run(() => payForBooking(booking.id, TEST_PAYMENT_TOKEN))}
        >
          Pay (test card)
        </button>
      )}
      {booking.canCancel && (
        <button type="button" className="btn-danger" disabled={busy} aria-label={`Cancel booking for ${title}`} onClick={cancel}>
          Cancel booking
        </button>
      )}
    </div>
  )
}
