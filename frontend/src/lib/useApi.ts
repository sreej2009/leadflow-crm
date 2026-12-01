import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Minimal data-fetching hook: loading / error / data plus a reload().
 * Ignores responses from stale requests so fast filter changes never show out-of-order results.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(true)
  const requestId = useRef(0)

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fetcher, deps)

  const load = useCallback(async () => {
    const id = ++requestId.current
    setLoading(true)
    setError(null)
    try {
      const result = await run()
      if (id === requestId.current) setData(result)
    } catch (e) {
      if (id === requestId.current) setError(e as Error)
    } finally {
      if (id === requestId.current) setLoading(false)
    }
  }, [run])

  useEffect(() => {
    load()
  }, [load])

  return { data, error, loading, reload: load, setData }
}
