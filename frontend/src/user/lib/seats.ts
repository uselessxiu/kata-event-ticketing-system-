export const seatsLabel = (remaining: number): string => {
  if (remaining <= 0) return 'Sold out'
  return `${remaining} ${remaining === 1 ? 'ticket' : 'tickets'} left`
}
