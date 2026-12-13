const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

export const formatPrice = (amount: number): string => (amount === 0 ? 'Free' : money.format(amount))
export const formatMoney = (amount: number): string => money.format(amount)
export const formatDate = (iso: string): string =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export const errorMessage = (err: unknown): string => (err instanceof Error ? err.message : 'Something went wrong')
