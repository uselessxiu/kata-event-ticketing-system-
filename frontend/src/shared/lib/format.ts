const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

export const formatPrice = (amount: number): string => (amount === 0 ? 'Free' : money.format(amount))
export const formatMoney = (amount: number): string => money.format(amount)
export const formatDate = (iso: string): string =>
  // Shown in the visitor's own time zone, and labelled with it.
  new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })

export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : 'Something went wrong')

export const isPast = (iso: string): boolean => Date.parse(iso) <= Date.now()
