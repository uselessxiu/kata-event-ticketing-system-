import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { listEvents } from '../api/events'
import { ErrorMessage, Loading } from '../components/Status'
import { useApi } from '../hooks/useApi'
import { formatDate, formatPrice } from '../lib/format'
import type { EventFilters } from '../types/api'

export function EventsPage() {
  const [draft, setDraft] = useState<EventFilters>({})
  const [filters, setFilters] = useState<EventFilters>({})
  const { data: events, error, loading } = useApi(() => listEvents(filters), [filters])

  const set = (key: keyof EventFilters) => (e: { target: { value: string } }) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }))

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
      <h1>Upcoming events</h1>

      <form className="filters" onSubmit={apply}>
        <input placeholder="Search title" value={draft.q ?? ''} onChange={set('q')} />
        <input placeholder="Category" value={draft.category ?? ''} onChange={set('category')} />
        <input placeholder="Location" value={draft.location ?? ''} onChange={set('location')} />
        <input type="number" min="0" placeholder="Max price" value={draft.maxPrice ?? ''} onChange={set('maxPrice')} />
        <button className="btn">Filter</button>
        <button type="button" className="btn btn-secondary" onClick={reset}>
          Clear
        </button>
      </form>

      <ErrorMessage message={error} />
      {loading && <Loading />}
      {!loading && !error && events?.length === 0 && <p className="muted">No events match your filters.</p>}

      <div className="grid">
        {events?.map((event) => (
          <Link key={event.id} to={`/events/${event.id}`} className="card event-card">
            <h2>{event.title}</h2>
            <p className="muted">{formatDate(event.date)}</p>
            <p>{event.location}</p>
            <p className="price">{formatPrice(event.price)}</p>
          </Link>
        ))}
      </div>
    </>
  )
}
