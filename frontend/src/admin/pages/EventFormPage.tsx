import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createEvent, listAllEvents, updateEvent } from '../../shared/api/admin'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { TextField } from '../../shared/components/TextField'
import { useAction } from '../../shared/hooks/useAction'
import { useApi } from '../../shared/hooks/useApi'
import type { AdminEvent, EventInput } from '../../shared/types/api'
import { PageHeader } from '../components/PageHeader'

/** ISO time -> the value a datetime-local input expects (the admin's local time). */
const toLocalInput = (iso: string) => {
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const toForm = (event?: AdminEvent) => ({
  title: event?.title ?? '',
  code: event?.code ?? '',
  description: event?.description ?? '',
  category: event?.category ?? '',
  location: event?.location ?? '',
  date: event ? toLocalInput(event.date) : '',
  price: event ? String(event.price) : '',
  capacity: event ? String(event.capacity) : '',
})
type Form = ReturnType<typeof toForm>

const toInput = (form: Form): EventInput => ({
  ...form,
  date: new Date(form.date).toISOString(),
  price: Number(form.price),
  capacity: Number(form.capacity),
})

function EventForm({ event, back }: { event?: AdminEvent; back: string }) {
  const navigate = useNavigate()
  const action = useAction()
  const [form, setForm] = useState(() => toForm(event))

  const field = (key: keyof Form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value })),
  })

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const status = submitter?.value === 'draft' ? 'draft' : 'published'

    const save = () => {
      // With no code, the server makes one up.
      if (!event) return createEvent({ ...toInput(form), code: form.code.trim() || undefined, status })

      // Send only what changed, so e.g. a price can be fixed without touching the date.
      const before = toForm(event)
      const next = toInput(form)
      const changes = Object.fromEntries(
        (Object.keys(form) as (keyof Form)[]).filter((k) => form[k] !== before[k]).map((k) => [k, next[k]]),
      )
      return Object.keys(changes).length ? updateEvent(event.id, changes) : Promise.resolve()
    }

    if (await action.run('save', save)) navigate(back)
  }

  return (
    <form className="card grid max-w-2xl gap-4 sm:grid-cols-2 sm:p-7" onSubmit={submit}>
      <TextField className="sm:col-span-2" label="Name" required {...field('title')} />
      <TextField
        className="sm:col-span-2"
        label={event ? 'Event code' : 'Event code (optional)'}
        required={Boolean(event)}
        maxLength={30}
        pattern="\s*[A-Za-z0-9_\-]+\s*"
        hint={
          event
            ? 'Letters, numbers, hyphens and underscores. No two events share a code.'
            : 'Letters, numbers, hyphens and underscores. Leave empty to have one made for you.'
        }
        {...field('code')}
      />
      <div className="grid gap-1.5 sm:col-span-2">
        <label htmlFor="description" className="text-sm font-medium">
          Description (optional)
        </label>
        <textarea id="description" rows={3} className="input py-2" {...field('description')} />
      </div>
      <TextField label="Venue" required {...field('location')} />
      <TextField label="Category" required hint="For example concert, conference, sports or theatre." {...field('category')} />
      <TextField className="sm:col-span-2" label="Date and time" type="datetime-local" required hint="In your local time." {...field('date')} />
      <TextField
        label="Ticket price (₹)"
        type="number"
        min="0"
        step="0.01"
        required
        hint={event ? 'Existing bookings keep their price.' : 'Use 0 for a free event, otherwise at least ₹1.'}
        {...field('price')}
      />
      <TextField label="Capacity" type="number" min="1" step="1" required {...field('capacity')} />

      <div className="grid gap-3 sm:col-span-2">
        <ErrorMessage message={action.error} />
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" value="published" disabled={action.busyId !== null}>
            {event ? 'Save changes' : 'Publish event'}
          </button>
          {!event && (
            <button className="btn-secondary" value="draft" disabled={action.busyId !== null}>
              Save as draft
            </button>
          )}
          <Link to={back} className="btn-secondary">
            Discard
          </Link>
        </div>
      </div>
    </form>
  )
}

export function NewEventPage({ back = '/admin/events' }: { back?: string }) {
  return (
    <>
      <PageHeader title="New event" />
      <EventForm back={back} />
    </>
  )
}

export function EditEventPage({
  back = '/admin/events',
  load = listAllEvents,
}: {
  back?: string
  load?: () => Promise<AdminEvent[]>
}) {
  const { id } = useParams()
  const { data: events, error, loading } = useApi(load, [id])
  const event = events?.find((e) => e.id === id)

  return (
    <>
      <PageHeader title="Edit event" />
      {loading ? (
        <Loading />
      ) : event && event.status !== 'cancelled' ? (
        <EventForm key={event.id} event={event} back={back} />
      ) : (
        <ErrorMessage message={error ?? (event ? 'Cancelled events cannot be edited.' : 'Event not found')} />
      )}
    </>
  )
}
