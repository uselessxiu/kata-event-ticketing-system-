import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listAllEvents, updateEvent } from '../../shared/api/admin'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useAction } from '../../shared/hooks/useAction'
import { useApi } from '../../shared/hooks/useApi'
import { formatDate, formatPrice, isPast } from '../../shared/lib/format'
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

export function EventsPage() {
  const { data: events, error, loading, reload } = useApi(listAllEvents, [])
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
        ? ` ${cancellation.failed} could not be refunded: handle them under Refunds.`
        : ''
      setNotice(`Event cancelled. ${cancellation.cancelled} ${cancellation.cancelled === 1 ? 'booking' : 'bookings'} cancelled, ${cancellation.refunded} refunded.${failed}`)
    })
    reload()
  }

  const visible = events?.filter(TABS[tab]) ?? []

  return (
    <>
      <PageHeader
        title="Events"
        action={
          <Link to="/admin/events/new" className="btn-primary">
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
            className="min-h-11 cursor-pointer rounded-lg px-3 text-sm font-medium text-zinc-700 hover:bg-zinc-100 aria-pressed:bg-indigo-50 aria-pressed:text-indigo-900"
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
              <li key={event.id} className="card flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{event.title}</h2>
                    <EventStatusBadge event={event} />
                  </div>
                  <p className="mt-1 text-sm text-zinc-600">
                    {formatDate(event.date)} · {event.location}
                  </p>
                  <p className="mt-1 text-sm tabular-nums">
                    {formatPrice(event.price)} · {event.ticketsBooked} of {event.capacity} booked
                  </p>
                </div>
                {event.status !== 'cancelled' && (
                  <div className="flex flex-wrap gap-2">
                    <Link to={`/admin/events/${event.id}/edit`} className="btn-secondary" aria-label={`Edit ${event.title}`}>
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
                      <button type="button" className="btn-danger" disabled={busy} onClick={() => cancel(event)}>
                        {busy ? 'Working…' : 'Cancel event'}
                      </button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </>
  )
}
