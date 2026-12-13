import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { getBooking } from '../../shared/api/bookings'
import { createRazorpayOrder, getPaymentConfig, payForBooking, verifyRazorpayPayment } from '../../shared/api/payments'
import { useAuth } from '../../shared/auth/useAuth'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useAction } from '../../shared/hooks/useAction'
import { useApi } from '../../shared/hooks/useApi'
import { usePageTitle } from '../../shared/hooks/usePageTitle'
import { TEST_PAYMENT_TOKENS } from '../../shared/lib/config'
import { formatDate, formatMoney } from '../../shared/lib/format'
import type { PaymentMethod } from '../../shared/types/api'
import { canPay } from '../lib/booking'
import { openRazorpay } from '../lib/razorpay'

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'card', label: 'Card' },
  { value: 'wallet', label: 'Digital wallet' },
]

function Choices<T extends string>(props: {
  legend: string
  name: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 font-semibold">{props.legend}</legend>
      {props.options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-zinc-300 px-3 has-checked:border-indigo-700 has-checked:bg-indigo-50"
        >
          <input
            type="radio"
            name={props.name}
            className="size-4 accent-indigo-700"
            checked={props.value === option.value}
            onChange={() => props.onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}

export function CheckoutPage() {
  usePageTitle('Payment')
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data, error, loading } = useApi(
    () => Promise.all([getBooking(id), getPaymentConfig()]).then(([booking, config]) => ({ booking, ...config })),
    [id],
  )
  const action = useAction()
  const [method, setMethod] = useState<PaymentMethod>('card')
  const [token, setToken] = useState(TEST_PAYMENT_TOKENS[0].token)

  if (loading) return <Loading />
  if (!data) return <ErrorMessage message={error ?? 'Booking not found'} />
  const { booking, provider } = data
  // Already paid, cancelled or too late: the booking page explains which.
  if (!canPay(booking)) return <Navigate to={`/bookings/${booking.id}`} replace />

  const pay = async (e: FormEvent) => {
    e.preventDefault()
    let paid = false
    await action.run('pay', async () => {
      if (provider === 'test') {
        await payForBooking(booking.id, method, token)
      } else {
        const result = await openRazorpay(await createRazorpayOrder(booking.id), {
          description: `${booking.quantity} × ${booking.event?.title ?? 'ticket'}`,
          name: user?.name,
          email: user?.email,
          payBy: booking.payBy,
        })
        if (!result) return // closed without paying
        await verifyRazorpayPayment(booking.id, result)
      }
      paid = true
    })
    if (paid) navigate(`/bookings/${booking.id}`, { replace: true, state: { justPaid: true } })
  }

  return (
    <>
      <Link to={`/bookings/${booking.id}`} className="link">
        Back to booking
      </Link>
      <h1 className="mt-3 text-2xl font-semibold tracking-tight">Payment</h1>

      <div className="mt-4 grid items-start gap-6 md:grid-cols-[2fr_3fr]">
        <section aria-labelledby="summary" className="card">
          <h2 id="summary" className="font-semibold">
            Order summary
          </h2>
          <p className="mt-3 font-medium">{booking.event?.title}</p>
          {booking.event && (
            <p className="text-sm text-zinc-600">
              {formatDate(booking.event.date)} · {booking.event.location}
            </p>
          )}
          <dl className="mt-4 divide-y divide-zinc-200 border-t border-zinc-200 text-sm tabular-nums">
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-zinc-600">
                {booking.quantity} × {formatMoney(booking.totalPrice / booking.quantity)}
              </dt>
              <dd>{formatMoney(booking.totalPrice)}</dd>
            </div>
            <div className="flex justify-between gap-4 py-2.5 text-base font-semibold">
              <dt>Total</dt>
              <dd>{formatMoney(booking.totalPrice)}</dd>
            </div>
          </dl>
          {booking.payBy && (
            <p className="mt-3 text-sm text-zinc-600">Your tickets are held until {formatDate(booking.payBy)}.</p>
          )}
        </section>

        <form className="card grid gap-5" onSubmit={pay}>
          {provider === 'test' ? (
            <>
              <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Test mode. No real money is taken and no card details are needed.
              </p>
              <Choices legend="Pay with" name="method" options={METHODS} value={method} onChange={setMethod} />
              <Choices
                legend="Test outcome"
                name="outcome"
                options={TEST_PAYMENT_TOKENS.map((t) => ({ value: t.token, label: t.label }))}
                value={token}
                onChange={setToken}
              />
            </>
          ) : (
            <div>
              <h2 className="font-semibold">Pay securely with Razorpay</h2>
              <p className="mt-1 text-sm text-zinc-600">
                Choose UPI, card, net banking or a wallet in Razorpay's window. Your payment details go to
                Razorpay, not to us.
              </p>
            </div>
          )}
          <ErrorMessage message={action.error} />
          <button className="btn-primary" disabled={action.busyId !== null}>
            {action.busyId ? 'Paying…' : `Pay ${formatMoney(booking.totalPrice)}`}
          </button>
          <p className="text-sm text-zinc-600">You can cancel for a full refund until the event starts.</p>
        </form>
      </div>
    </>
  )
}
