import { useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { checkIn } from '../../shared/api/admin'
import { ErrorMessage } from '../../shared/components/Status'
import { TextField } from '../../shared/components/TextField'
import { useAction } from '../../shared/hooks/useAction'
import { formatDate } from '../../shared/lib/format'
import type { CheckInResult } from '../../shared/types/api'
import { PageHeader } from '../components/PageHeader'

/** Accepts a typed ID, or the whole address that a scanner reads from a ticket's QR code. */
const readCode = (input: string) => /TKT-[0-9A-Z]{5}-[0-9A-Z]{5}/i.exec(input)?.[0] ?? input.trim()

/** Also the organizer's check-in screen, which is given their own `send`. */
export function CheckInPage({ send = checkIn }: { send?: typeof checkIn }) {
  const [params] = useSearchParams()
  const action = useAction()
  const [code, setCode] = useState(params.get('code') ?? '')
  const [admitted, setAdmitted] = useState<CheckInResult | null>(null)
  const input = useRef<HTMLDivElement>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setAdmitted(null)
    if (await action.run('check-in', async () => setAdmitted(await send(readCode(code))))) setCode('')
    // Ready for the next ticket.
    input.current?.querySelector('input')?.focus()
  }

  return (
    <>
      <PageHeader title="Check in" description="Scan a ticket's QR code, or type its ID." />
      <form className="card grid max-w-md gap-4" onSubmit={submit}>
        <div ref={input}>
          <TextField label="Ticket ID" required autoFocus autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
        <ErrorMessage message={action.error} />
        {admitted && (
          <div role="status" className="rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-green-900">
            <p className="font-semibold">
              Admit {admitted.name}: {admitted.seats === 1 ? '1 person' : `${admitted.seats} people`}
            </p>
            <p className="text-sm">
              {admitted.eventTitle} (Event ID {admitted.eventNumber}) · {formatDate(admitted.checkedInAt)}
            </p>
          </div>
        )}
        <button className="btn-primary justify-self-start" disabled={action.busyId !== null}>
          Check in
        </button>
      </form>
    </>
  )
}
