import { ChevronsUpDown, LogOut } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { ROLE_TITLE, useSignOut } from '../lib/user'
import { Avatar } from './ui'
import { Popover } from './Popover'

/** Account card at the bottom of the sidebar; opens upward. The header uses ProfileMenu. */
export function UserMenu() {
  const { user, isAdmin } = useAuth()
  const signOut = useSignOut()
  if (!user) return null

  return (
    <Popover
      label={`Account menu for ${user.name}`}
      className="sidebar-user"
      placement="up"
      trigger={
        <>
          <Avatar name={user.name} />
          <span className="who">
            <strong>{user.name}</strong>
            <span>{ROLE_TITLE[user.role]}</span>
          </span>
          <ChevronsUpDown size={16} aria-hidden />
        </>
      }
    >
      {() => (
        <>
          <div className="popover-head" style={{ color: 'var(--text)' }}>
            <div style={{ fontWeight: 620, fontSize: 13.5 }}>{user.name}</div>
            <div className="muted" style={{ fontWeight: 400 }}>{user.email}</div>
            <div className="role-chip" style={{ marginTop: 4 }}>
              {ROLE_TITLE[user.role]}{isAdmin ? ' · Admin access' : ''}
            </div>
          </div>
          <div className="menu-sep" />
          <button className="menu-item" onClick={signOut}><LogOut size={15} /> Sign out</button>
        </>
      )}
    </Popover>
  )
}
