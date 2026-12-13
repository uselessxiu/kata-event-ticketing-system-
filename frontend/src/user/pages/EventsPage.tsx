import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { listEvents } from '../../shared/api/events'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { TextField } from '../../shared/components/TextField'
import { useApi } from '../../shared/hooks/useApi'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { formatDate, formatPrice, isPast } from '../../shared/lib/format'
import { seatsLabel } from '../lib/seats'
import type { EventFilters } from '../../shared/types/api'

export function EventsPage() {
  usePageTitle('Events')
  const [draft, setDraft] = useState<EventFilters>({})
  const [filters, setFilters] = useState<EventFilters>({})
  // The catalogue only offers events that are still to come.
  const { data: events, error, loading } = useApi(
    () => {
      const now = new Date().toISOString()
      // Date inputs give a day; include the whole of the "to" day.
      const from = filters.from ? new Date(`${filters.from}T00:00`).toISOString() : now
      const to = filters.to ? new Date(`${filters.to}T23:59:59`).toISOString() : undefined
      return listEvents({ ...filters, from: from < now ? now : from, to })
    },
    [filters],
  )

  const field = (key: keyof EventFilters) => ({
    value: draft[key] ?? '',
    onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value })),
  })

  const apply = (e: FormEvent) => {
    e.preventDefault()
    setFilters(draft)
  }

  const reset = () => {
    setDraft({})
    setFilters({})
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Upcoming events</h1>

      <form role="search" aria-label="Filter events" className="mt-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={apply}>
        <TextField label="Title" type="search" {...field('q')} />
        <TextField label="Category" {...field('category')} />
        <TextField label="Location" {...field('location')} />
        <TextField label="Max price (₹)" type="number" min="0" {...field('maxPrice')} />
        <TextField label="From date" type="date" {...field('from')} />
        <TextField label="To date" type="date" {...field('to')} />
        <div className="flex gap-2 sm:col-span-2">
          <button className="btn-primary">Filter</button>
          <button type="button" className="btn-secondary" onClick={reset}>
            Clear
          </button>
        </div>
      </form>

      <div className="mt-6" aria-busy={loading}>
        <ErrorMessage message={error} />
        {loading && <Loading />}
        {!loading && !error && events?.length === 0 && <p className="text-zinc-600">No events match your filters.</p>}

        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {events?.map((event) => {
            const remaining = event.ticketsRemaining ?? event.capacity
            const blocked = isPast(event.date) ? 'Already started' : remaining <= 0 ? 'Sold out' : null
            return (
              <li key={event.id} className="card flex flex-col">
                <h2 className="font-semibold">
                  <Link to={`/events/${event.id}`} className="hover:underline">
                    {event.title}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-zinc-600">{formatDate(event.date)}</p>
                <p className="text-sm text-zinc-600">{event.location}</p>
                <p className="mt-3 font-medium tabular-nums">{formatPrice(event.price)}</p>
                <p className="mt-1 text-sm text-zinc-600">{seatsLabel(remaining)}</p>
                <p className="mt-2 mb-4 text-xs text-zinc-600 tabular-nums">Event ID {event.eventNumber}</p>
                {/* The number of tickets is chosen on the event's page. */}
                {blocked ? (
                  <button type="button" className="btn-primary mt-auto" disabled>
                    {blocked}
                  </button>
                ) : (
                  <Link to={`/events/${event.id}`} className="btn-primary mt-auto" aria-label={`Book ${event.title}`}>
                    Book
                  </Link>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
