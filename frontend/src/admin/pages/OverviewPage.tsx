import { Link } from 'react-router-dom'
import { getStats, listAllEvents } from '../../shared/api/admin'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useApi } from '../../shared/hooks/useApi'
import { formatDate, formatMoney } from '../../shared/lib/format'
import { PageHeader } from '../components/PageHeader'

export function OverviewPage() {
  const { data, error, loading } = useApi(async () => {
    const [stats, events] = await Promise.all([getStats(), listAllEvents()])
    const upcoming = events.filter((e) => e.status === 'published' && Date.parse(e.date) > Date.now())
    return { stats, upcoming }
  }, [])

  return (
    <>
      <PageHeader
        title="Overview"
        action={
          <Link to="/admin/events/new" className="btn-primary">
            New event
          </Link>
        }
      />
      <ErrorMessage message={error} />
      {loading && !data && <Loading />}
      {data && (
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_2fr]">
          <section className="card" aria-labelledby="status-heading">
            <h2 id="status-heading" className="font-semibold">
              Platform status
            </h2>
            <dl className="mt-2 divide-y divide-zinc-200 text-sm">
              {[
                ['Published events', data.stats.events.published],
                ['Drafts', data.stats.events.draft],
                ['Cancelled events', data.stats.events.cancelled],
                ['Tickets booked', data.stats.ticketsBooked],
                ['Tickets confirmed', data.stats.ticketsPaid],
                ['Revenue', formatMoney(data.stats.revenue)],
                ['Refunded', formatMoney(data.stats.refunded)],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 py-2">
                  <dt className="text-zinc-600">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="card" aria-labelledby="upcoming-heading">
            <h2 id="upcoming-heading" className="font-semibold">
              Next events
            </h2>
            {data.upcoming.length === 0 && <p className="mt-2 text-zinc-600">Nothing upcoming. Publish an event to see it here.</p>}
            <ul className="mt-2 divide-y divide-zinc-200">
              {data.upcoming.slice(0, 5).map((event) => (
                <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <Link to={`/admin/payments/${event.id}`} className="link">
                      {event.title}
                    </Link>
                    <p className="text-sm text-zinc-600">{formatDate(event.date)}</p>
                  </div>
                  <p className="text-sm tabular-nums">
                    {event.ticketsBooked} of {event.capacity} booked
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </>
  )
}
