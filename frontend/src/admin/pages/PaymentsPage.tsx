import { Link } from 'react-router-dom'
import { listAllEvents } from '../../shared/api/admin'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useApi } from '../../shared/hooks/useApi'
import { formatDate, formatMoney } from '../../shared/lib/format'
import { EventStatusBadge } from '../components/EventStatusBadge'
import { PageHeader } from '../components/PageHeader'

export function PaymentsPage() {
  const { data, error, loading } = useApi(listAllEvents, [])
  const events = data?.filter((e) => e.status !== 'draft')

  return (
    <>
      <PageHeader title="Payments" description="Attendance and takings for each event." />
      <ErrorMessage message={error} />
      {loading && !data && <Loading />}
      {events?.length === 0 && <p className="text-zinc-600">No published events yet.</p>}
      <ul className="grid gap-3">
        {events?.map((event) => (
          <li key={event.id} className="card flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{event.title}</h2>
                <EventStatusBadge event={event} />
              </div>
              <p className="mt-1 text-sm text-zinc-600">{formatDate(event.date)}</p>
              <p className="mt-2 text-sm tabular-nums">
                <strong>{event.ticketsBooked}</strong> coming of {event.capacity} · {event.ticketsPaid} confirmed ·{' '}
                {formatMoney(event.revenue)} collected
              </p>
            </div>
            <Link to={`/admin/payments/${event.id}`} className="btn-secondary" aria-label={`View attendees of ${event.title}`}>
              View attendees
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
