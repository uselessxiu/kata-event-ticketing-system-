import { useState } from 'react'
import { errorMessage } from '../lib/format'

/** Tracks one user-triggered request at a time: which item is busy, and what went wrong. */
export function useAction() {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = async (id: string, action: () => Promise<unknown>): Promise<boolean> => {
    setBusyId(id)
    setError(null)
    try {
      await action()
      return true
    } catch (err) {
      setError(errorMessage(err))
      return false
    } finally {
      setBusyId(null)
    }
  }

  return { busyId, error, run }
}
