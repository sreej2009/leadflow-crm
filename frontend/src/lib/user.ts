import { useNavigate } from 'react-router-dom'
import type { Role } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { clearUsersCache } from './useUsers'

/** Job title shown next to the user. Derived from the role; no extra profile data exists. */
export const ROLE_TITLE: Record<Role, string> = {
  ADMIN: 'Sales Manager',
  SALES_REP: 'Sales Representative',
}

/** Shared sign-out used by every account menu: clears cached data, ends the session, goes to login. */
export function useSignOut() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  return () => {
    clearUsersCache()
    logout()
    navigate('/login')
  }
}
