import { useEffect, useState } from 'react'
import { api } from '../api/client'
import type { User } from '../api/types'

let cache: Promise<User[]> | null = null

/** Team directory for owner filters / pickers. Fetched once per session. */
export function useUsers() {
  const [users, setUsers] = useState<User[]>([])
  useEffect(() => {
    if (!cache) cache = api.users().catch((e) => { cache = null; throw e })
    let alive = true
    cache.then((u) => alive && setUsers(u)).catch(() => {})
    return () => { alive = false }
  }, [])
  return users
}

export function clearUsersCache() {
  cache = null
}
