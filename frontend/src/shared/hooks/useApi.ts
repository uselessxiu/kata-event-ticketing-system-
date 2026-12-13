import { useCallback, useEffect, useState } from 'react'
import { errorMessage } from '../lib/format'

interface ApiState<T> {
  data: T | null
  error: string | null
  loading: boolean
  reload: () => void
}

/**
 * Runs `loader` on mount and whenever `deps` change (deps must be JSON-serialisable); ignores results
 * from outdated requests. `loading` is true until the result for the current deps has arrived; the
 * previous data stays available meanwhile.
 */
export function useApi<T>(loader: () => Promise<T>, deps: unknown[]): ApiState<T> {
  const [version, setVersion] = useState(0)
  const key = JSON.stringify([deps, version])
  const [result, setResult] = useState<{ key: string; data: T | null; error: string | null } | null>(null)

  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let cancelled = false
    loader()
      .then((data) => {
        if (!cancelled) setResult({ key, data, error: null })
      })
      .catch((err) => {
        if (!cancelled) setResult((prev) => ({ key, data: prev?.data ?? null, error: errorMessage(err) }))
      })
    return () => {
      cancelled = true
    }
    // `key` stands for `deps`; `loader` is recreated on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  const settled = result?.key === key
  return { data: result?.data ?? null, error: settled ? result.error : null, loading: !settled, reload }
}
