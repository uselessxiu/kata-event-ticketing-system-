import { Link } from 'react-router-dom'
import { listMyBookings } from '../../shared/api/bookings'
import { listMyPayments } from '../../shared/api/payments'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useApi } from '../../shared/hooks/useApi'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { formatDate, formatMoney } from '../../shared/lib/format'

const METHOD_LABELS = { card: 'Card', wallet: 'Wallet', upi: 'UPI', netbanking: 'Net banking', other: 'Online' }

export function PaymentsPage() {
  usePageTitle('Payments')
  const { data, error, loading } = useApi(async () => {
    const [payments, bookings] = await Promise.all([listMyPayments(), listMyBookings()])
    return { payments, titles: new Map(bookings.map((b) => [b.id, b.event?.title])) }
  }, [])

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
      <div className="mt-4 grid gap-3">
        <ErrorMessage message={error} />
        {loading && !data && <Loading />}
        {data?.payments.length === 0 && <p className="text-zinc-600">You haven't made any payments yet.</p>}
        {data && data.payments.length > 0 && (
          <ul className="card divide-y divide-zinc-200 py-0">
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <Link to={`/bookings/${p.bookingId}`} className="link">
                    {data.titles.get(p.bookingId) ?? 'Booking'}
                  </Link>
                  <p className="text-sm text-zinc-600">
                    {formatDate(p.createdAt)} · {METHOD_LABELS[p.method]}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-medium tabular-nums">{formatMoney(p.amount)}</p>
                  <p className="text-sm text-zinc-600">
                    {p.status === 'refunded' ? `Refunded${p.refundedAt ? ` ${formatDate(p.refundedAt)}` : ''}` : 'Paid'}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}
