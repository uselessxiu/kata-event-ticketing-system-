import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { listTickets } from '../../shared/api/bookings'
import { ErrorMessage, Loading } from '../../shared/components/Status'
import { useApi } from '../../shared/hooks/useApi'
import { formatDate } from '../../shared/lib/format'
import type { Ticket } from '../../shared/types/api'

/** The QR code opens the admin check-in page, so any phone camera can be used at the door. */
function QrCode({ code }: { code: string }) {
  const [src, setSrc] = useState<string | null>(null)

  useEffect(() => {
    QRCode.toDataURL(`${window.location.origin}/admin/check-in?code=${code}`, { margin: 1, width: 320 })
      .then(setSrc)
      .catch(() => setSrc(null)) // the written ID below still works
  }, [code])

  return src ? <img src={src} alt={`QR code for ticket ${code}`} className="size-40" /> : <div className="size-40" />
}

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`)

export function Tickets({ bookingId }: { bookingId: string }) {
  const { data, error, loading } = useApi(() => listTickets(bookingId), [bookingId])

  return (
    <section aria-labelledby="tickets" className="mt-5">
      <h2 id="tickets" className="font-semibold">
        Your ticket
      </h2>
      {loading && <Loading />}
      <ErrorMessage message={error} />
      {data?.map((ticket: Ticket) => (
        <div key={ticket.code} className="mt-3 flex w-fit flex-col items-center gap-1 rounded-lg border border-zinc-300 p-3 text-center">
          <QrCode code={ticket.code} />
          <p className="font-mono text-sm font-semibold">{ticket.code}</p>
          <p className="text-sm font-medium">Admits {people(ticket.seats)}</p>
          {ticket.seats > 1 && <p className="max-w-44 text-sm text-zinc-600">Everyone on this booking enters together.</p>}
          {ticket.checkedInAt && <p className="text-sm text-green-900">Checked in {formatDate(ticket.checkedInAt)}</p>}
        </div>
      ))}
    </section>
  )
}
