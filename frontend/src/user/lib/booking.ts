import { formatDate, formatMoney, isPast } from '../../shared/lib/format'
import type { BookingDetails } from '../../shared/types/api'

interface Label {
  label: string
  style: string
}

/** One status for a booking, in words, covering both the booking and its money. */
export const bookingStatus = ({ status, paymentStatus, expired }: BookingDetails): Label => {
  if (paymentStatus === 'refund_pending') return { label: 'Refund pending', style: 'bg-amber-100 text-amber-900' }
  if (paymentStatus === 'refunded') return { label: 'Cancelled and refunded', style: 'bg-zinc-100 text-zinc-800' }
  if (expired) return { label: 'Expired', style: 'bg-zinc-100 text-zinc-700' }
  if (status === 'cancelled') return { label: 'Cancelled', style: 'bg-zinc-100 text-zinc-700' }
  if (paymentStatus === 'free') return { label: 'Confirmed', style: 'bg-green-100 text-green-900' }
  if (paymentStatus === 'paid') return { label: 'Paid', style: 'bg-green-100 text-green-900' }
  return { label: 'Awaiting payment', style: 'bg-amber-100 text-amber-900' }
}

/** A sentence explaining where the money is. */
export const refundMessage = ({ status, paymentStatus, refund, expired, payBy }: BookingDetails): string => {
  if (refund) return `${formatMoney(refund.amount)} was refunded on ${formatDate(refund.createdAt)}.`
  if (paymentStatus === 'refund_pending') {
    return 'The event was cancelled and your refund has not gone through yet. The organiser can issue it.'
  }
  if (expired) return 'Not paid in time, so the tickets were released. Nothing was charged.'
  if (status === 'cancelled') return 'Nothing was charged, so there is nothing to refund.'
  if (paymentStatus === 'paid') return 'Paid in full. Cancelling before the event starts refunds it.'
  if (paymentStatus === 'free') return 'This booking is free. There is nothing to pay.'
  return payBy ? `Not paid yet. Pay by ${formatDate(payBy)} to keep your tickets.` : 'Not paid yet.'
}

/** Unpaid, not cancelled, and for an event that is still going ahead and hasn't started. */
export const canPay = ({ status, paymentStatus, event }: BookingDetails): boolean =>
  status === 'confirmed' && paymentStatus === 'unpaid' && !!event && event.status !== 'cancelled' && !isPast(event.date)
