import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listMyBookings } from '../../shared/api/bookings'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useAction } from '../../shared/hooks/useAction'
import { useApi } from '../../shared/hooks/useApi'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { formatDate, formatPrice, isPast } from '../../shared/lib/format'
import type { BookingDetails } from '../../shared/types/api'
import { BookingActions } from '../components/BookingActions'
import { bookingStatus } from '../lib/booking'

const over = (b: BookingDetails) => !!b.event && isPast(b.event.date)

const TABS = {
  Upcoming: (b: BookingDetails) => b.status !== 'cancelled' && !over(b),
  Past: (b: BookingDetails) => b.status !== 'cancelled' && over(b),
  Cancelled: (b: BookingDetails) => b.status === 'cancelled',
}
type Tab = keyof typeof TABS

export function MyBookingsPage() {
  usePageTitle('My bookings')
  const { data: bookings, error, loading, reload } = useApi(listMyBookings, [])
  const action = useAction()
  const [tab, setTab] = useState<Tab>('Upcoming')

  const run = async (id: string, work: () => Promise<unknown>) => {
    await action.run(id, work)
    reload()
  }

  const visible = bookings?.filter(TABS[tab]) ?? []

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">My bookings</h1>

      <div role="group" aria-label="Show bookings" className="mt-4 flex flex-wrap gap-1">
        {(Object.keys(TABS) as Tab[]).map((name) => (
          <button key={name} type="button" aria-pressed={tab === name} className="tab" onClick={() => setTab(name)}>
            {name} ({bookings?.filter(TABS[name]).length ?? 0})
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-3">
        <ErrorMessage message={error ?? action.error} />
        {loading && !bookings && <Loading />}
        {bookings && visible.length === 0 && (
          <p className="text-zinc-600">
            No {tab.toLowerCase()} bookings.{' '}
            <Link to="/" className="link">
              Browse events
            </Link>
          </p>
        )}

        <ul className="grid gap-3">
          {visible.map((booking) => {
            const status = bookingStatus(booking)
            const title = booking.event?.title ?? 'Event'
            return (
              <li key={booking.id} className="card flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">
                      <Link to={`/bookings/${booking.id}`} className="link">
                        {title}
                      </Link>
                    </h2>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${status.style}`}>{status.label}</span>
                  </div>
                  {booking.event && (
                    <p className="mt-1 text-sm text-zinc-600">
                      {formatDate(booking.event.date)} · {booking.event.location}
                      {booking.event.status === 'cancelled' && ' · Event cancelled'}
                    </p>
                  )}
                  <p className="mt-1 text-sm tabular-nums">
                    {booking.quantity} × ticket · {formatPrice(booking.totalPrice)}
                    {booking.payBy && ` · Pay by ${formatDate(booking.payBy)}`}
                  </p>
                </div>
                <BookingActions booking={booking} busy={action.busyId === booking.id} run={(work) => void run(booking.id, work)} />
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
