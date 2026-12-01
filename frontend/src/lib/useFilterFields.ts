import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { FilterField } from '../api/types'
import { useAuth } from '../auth/AuthContext'

// Cached per user: admins get an Owner field (with the team as options), reps do not.
let cache: { userId: number; promise: Promise<FilterField[]> } | null = null

export function useFilterFields() {
  const { user } = useAuth()
  const [fields, setFields] = useState<FilterField[]>([])

  useEffect(() => {
    if (!user) return
    if (!cache || cache.userId !== user.id) {
      cache = { userId: user.id, promise: api.filterFields().catch((e) => { cache = null; throw e }) }
    }
    let alive = true
    cache.promise.then((f) => alive && setFields(f)).catch(() => {})
    return () => { alive = false }
  }, [user])

  return fields
}
