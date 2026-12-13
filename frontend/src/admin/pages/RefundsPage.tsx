import { useState, type FormEvent } from 'react'
import { listAllBookings, listRefunds, refundBooking } from '../../shared/api/admin'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { TextField } from '../../shared/components/TextField'
import { useAction } from '../../shared/hooks/useAction'
import { useApi } from '../../shared/hooks/useApi'
import { formatDate, formatMoney } from '../../shared/lib/format'
import { PageHeader } from '../components/PageHeader'

export function RefundsPage() {
  const { data, error, loading, reload } = useApi(async () => {
    const [bookings, refunds] = await Promise.all([listAllBookings(), listRefunds()])
    return { paid: bookings.filter((b) => b.status === 'paid' && b.totalPrice > 0), refunds, byId: new Map(bookings.map((b) => [b.id, b])) }
  }, [])
  const action = useAction()
  const [openId, setOpenId] = useState<string | null>(null)
  const [reason, setReason] = useState('')

  const open = (id: string | null) => {
    setOpenId(id)
    setReason('')
  }

  const submit = async (e: FormEvent, bookingId: string) => {
    e.preventDefault()
    if (await action.run(bookingId, () => refundBooking(bookingId, reason))) {
      open(null)
      reload()
    }
  }

  return (
    <>
      <PageHeader title="Refunds" description="A refund returns the full amount and cancels the booking." />
      <div className="grid gap-3">
        <ErrorMessage message={error ?? action.error} />
        {loading && !data && <Loading />}
      </div>

      {data && (
        <div className="grid gap-8">
          <section aria-labelledby="refundable">
            <h2 id="refundable" className="mb-3 font-semibold">
              Paid bookings
            </h2>
            {data.paid.length === 0 && <p className="text-zinc-600">There are no paid bookings to refund.</p>}
            <ul className="grid gap-3">
              {data.paid.map((b) => (
                <li key={b.id} className="card">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <p className="font-medium">
                        {b.userName} · {formatMoney(b.totalPrice)}
                      </p>
                      <p className="text-sm text-zinc-600">
                        {b.eventTitle} · {b.quantity} × ticket
                      </p>
                    </div>
                    {openId !== b.id && (
                      <button type="button" className="btn-secondary" onClick={() => open(b.id)} aria-label={`Refund ${b.userName} for ${b.eventTitle}`}>
                        Refund
                      </button>
                    )}
                  </div>
                  {openId === b.id && (
                    <form className="mt-4 grid gap-3 sm:flex sm:items-end" onSubmit={(e) => submit(e, b.id)}>
                      <TextField className="sm:flex-1" label="Reason (optional)" maxLength={500} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
                      <button className="btn-danger" disabled={action.busyId === b.id}>
                        {action.busyId === b.id ? 'Refunding…' : `Refund ${formatMoney(b.totalPrice)}`}
                      </button>
                      <button type="button" className="btn-secondary" onClick={() => open(null)}>
                        Keep booking
                      </button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="history">
            <h2 id="history" className="mb-3 font-semibold">
              Refund history
            </h2>
            {data.refunds.length === 0 && <p className="text-zinc-600">No refunds yet.</p>}
            {data.refunds.length > 0 && (
              <ul className="card divide-y divide-zinc-200 py-0">
                {data.refunds.map((r) => {
                  const b = data.byId.get(r.bookingId)
                  return (
                    <li key={r.id} className="py-3">
                      <p className="font-medium tabular-nums">
                        {formatMoney(r.amount)} to {b?.userName ?? 'Unknown'}
                      </p>
                      <p className="text-sm text-zinc-600">
                        {b?.eventTitle} · {formatDate(r.createdAt)}
                        {r.reason && ` · ${r.reason}`}
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  )
}
