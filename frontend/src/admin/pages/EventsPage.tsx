import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { addSeats, listAllEvents, updateEvent } from '../../shared/api/admin'
import { deleteEvent } from '../../shared/api/organizer'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useAction } from '../../shared/hooks/useAction'
import { useApi } from '../../shared/hooks/useApi'
import { formatDate, formatMoney, formatPrice, isPast } from '../../shared/lib/format'
import type { AdminEvent } from '../../shared/types/api'
import { EventStatusBadge } from '../components/EventStatusBadge'
import { PageHeader } from '../components/PageHeader'

const TABS = {
  Upcoming: (e: AdminEvent) => e.status === 'published' && !isPast(e.date),
  Drafts: (e: AdminEvent) => e.status === 'draft',
  Past: (e: AdminEvent) => e.status === 'published' && isPast(e.date),
  Cancelled: (e: AdminEvent) => e.status === 'cancelled',
}
type Tab = keyof typeof TABS

/** The admin's events screen. Organizers get the same one, limited to their own events. */
export function EventsPage({ organizer = false, load = listAllEvents }: { organizer?: boolean; load?: () => Promise<AdminEvent[]> }) {
  const base = organizer ? '/organizer/events' : '/admin/events'
  const { data: events, error, loading, reload } = useApi(load, [])
  const action = useAction()
  const [tab, setTab] = useState<Tab>('Upcoming')
  const [notice, setNotice] = useState<string | null>(null)

  const setStatus = async (event: AdminEvent, status: 'draft' | 'published') => {
    setNotice(null)
    if (await action.run(event.id, () => updateEvent(event.id, { status }))) {
      setNotice(status === 'published' ? `"${event.title}" is now public.` : `"${event.title}" moved to drafts.`)
      reload()
    }
  }

  const [adding, setAdding] = useState<string | null>(null) // the event whose "add seats" box is open
  const [seats, setSeats] = useState('')

  const submitSeats = async (e: FormEvent, event: AdminEvent) => {
    e.preventDefault()
    setNotice(null)
    if (await action.run(event.id, () => addSeats(event.id, Number(seats)))) {
      setNotice(`Added ${seats} ${seats === '1' ? 'seat' : 'seats'} to "${event.title}".`)
      setAdding(null)
      reload()
    }
  }

  const cancel = async (event: AdminEvent) => {
    const sure = window.confirm(
      `Cancel "${event.title}"? All bookings are cancelled and paid ones refunded. This cannot be undone.`,
    )
    if (!sure) return
    setNotice(null)
    await action.run(event.id, async () => {
      const { cancellation } = await updateEvent(event.id, { status: 'cancelled' })
      if (!cancellation) return
      const failed = cancellation.failed
        ? ` ${cancellation.failed} could not be refunded: ${organizer ? 'ask the administrator to refund them' : 'handle them under Refunds'}.`
        : ''
      setNotice(`Event cancelled. ${cancellation.cancelled} ${cancellation.cancelled === 1 ? 'booking' : 'bookings'} cancelled, ${cancellation.refunded} refunded.${failed}`)
    })
    reload()
  }

  const remove = async (event: AdminEvent) => {
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) return
    setNotice(null)
    if (await action.run(event.id, () => deleteEvent(event.id))) {
      setNotice(`"${event.title}" was deleted.`)
      reload()
    }
  }

  const visible = events?.filter(TABS[tab]) ?? []

  return (
    <>
      <PageHeader
        title={organizer ? 'My events' : 'Events'}
        action={
          <Link to={`${base}/new`} className="btn-primary">
            New event
          </Link>
        }
      />

      <div role="group" aria-label="Show events" className="mb-4 flex flex-wrap gap-1">
        {(Object.keys(TABS) as Tab[]).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            className="tab"
            onClick={() => setTab(name)}
          >
            {name} ({events?.filter(TABS[name]).length ?? 0})
          </button>
        ))}
      </div>

      <div className="grid gap-3">
        <ErrorMessage message={error ?? action.error} />
        {notice && (
          <p role="status" className="rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-900">
            {notice}
          </p>
        )}
        {loading && !events && <Loading />}
        {events && visible.length === 0 && <p className="text-zinc-600">No {tab.toLowerCase()} events.</p>}

        <ul className="grid gap-3">
          {visible.map((event) => {
            const busy = action.busyId === event.id
            return (
              <li key={event.id} className="card flex flex-col gap-4 md:flex-row md:flex-wrap md:items-center md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{event.title}</h2>
                    <EventStatusBadge event={event} />
                  </div>
                  <p className="mt-1 text-sm text-zinc-600">
                    {formatDate(event.date)} · {event.location} · Event ID {event.eventNumber} · Code {event.code}
                  </p>
                  <p className="mt-1 text-sm tabular-nums">
                    {formatPrice(event.price)} · {event.ticketsBooked} of {event.capacity} booked
                    {organizer && ` · ${formatMoney(event.revenue)} collected`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {organizer && event.ticketsBooked > 0 && (
                    <Link to={`${base}/${event.id}/attendees`} className="btn-secondary" aria-label={`Attendees of ${event.title}`}>
                      Attendees
                    </Link>
                  )}
                  {event.status !== 'cancelled' && (
                    <>
                      <Link to={`${base}/${event.id}/edit`} className="btn-secondary" aria-label={`Edit ${event.title}`}>
                        Edit
                      </Link>
                      {event.status === 'draft' && (
                        <button type="button" className="btn-primary" disabled={busy} onClick={() => setStatus(event, 'published')}>
                          Publish
                        </button>
                      )}
                      {event.status === 'published' && event.ticketsBooked === 0 && !isPast(event.date) && (
                        <button type="button" className="btn-secondary" disabled={busy} onClick={() => setStatus(event, 'draft')}>
                          Unpublish
                        </button>
                      )}
                      {!isPast(event.date) && (
                        <button
                          type="button"
                          className="btn-secondary"
                          aria-expanded={adding === event.id}
                          aria-label={`Add seats to ${event.title}`}
                          onClick={() => {
                            setAdding(adding === event.id ? null : event.id)
                            setSeats('')
                          }}
                        >
                          Add seats
                        </button>
                      )}
                      {!isPast(event.date) && (
                        <button type="button" className="btn-danger" disabled={busy} onClick={() => cancel(event)}>
                          {busy ? 'Working…' : 'Cancel event'}
                        </button>
                      )}
                    </>
                  )}
                  {organizer && event.ticketsBooked === 0 && (
                    <button type="button" className="btn-danger" disabled={busy} onClick={() => remove(event)} aria-label={`Delete ${event.title}`}>
                      Delete
                    </button>
                  )}
                </div>
                {adding === event.id && (
                  <form className="flex flex-wrap items-end gap-2 md:w-full md:justify-end" onSubmit={(e) => submitSeats(e, event)}>
                    <label className="grid gap-1 text-sm font-medium">
                      Seats to add
                      <input
                        className="input w-32"
                        type="number"
                        min="1"
                        step="1"
                        required
                        autoFocus
                        value={seats}
                        onChange={(e) => setSeats(e.target.value)}
                      />
                    </label>
                    <button className="btn-primary" disabled={busy}>
                      Add
                    </button>
                  </form>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
