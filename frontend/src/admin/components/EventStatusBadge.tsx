import { isPast } from '../../shared/lib/format'
import type { EventItem } from '../../shared/types/api'

/** Status in words (never colour alone). Published events in the past read as "Ended". */
export function EventStatusBadge({ event }: { event: EventItem }) {
  const ended = event.status === 'published' && isPast(event.date)
  const [label, style] = ended
    ? ['Ended', 'bg-zinc-100 text-zinc-700']
    : {
        published: ['Published', 'bg-green-100 text-green-900'],
        draft: ['Draft', 'bg-amber-100 text-amber-900'],
        cancelled: ['Cancelled', 'bg-red-100 text-red-900'],
      }[event.status]

  return <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-medium ${style}`}>{label}</span>
}
