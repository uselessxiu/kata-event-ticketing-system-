import type { CheckoutOrder } from '../../shared/types/api'

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'

type RazorpayResult = Record<'razorpay_order_id' | 'razorpay_payment_id' | 'razorpay_signature', string>

interface RazorpayOptions {
  key: string
  order_id: string
  amount: number
  currency: string
  name: string
  description: string
  prefill: { name?: string; email?: string }
  handler: (result: RazorpayResult) => void
  modal: { ondismiss: () => void }
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void }
  }
}

/** Loaded only when someone is about to pay. A failed load can be retried. */
const loadScript = () =>
  new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve()
    const script = document.createElement('script')
    script.src = SCRIPT
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      reject(new Error('Could not load Razorpay. Check your connection and try again.'))
    }
    document.body.append(script)
  })

/**
 * Opens Razorpay's payment window. Resolves with the signed result once paid, or null if the
 * customer closes it. Failed attempts are shown inside the window, where they can be retried.
 */
export const openRazorpay = async (
  order: CheckoutOrder,
  details: { description: string; name?: string; email?: string },
): Promise<RazorpayResult | null> => {
  await loadScript()
  return new Promise((resolve) => {
    new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'Event Tickets',
      description: details.description,
      prefill: { name: details.name, email: details.email },
      handler: resolve,
      modal: { ondismiss: () => resolve(null) },
    }).open()
  })
}
