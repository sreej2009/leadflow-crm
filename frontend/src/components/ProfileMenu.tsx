import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { CalendarCheck2, ChevronDown, LogOut, Users } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { ROLE_TITLE, useSignOut } from '../lib/user'
import { Avatar } from './ui'
import { Popover } from './Popover'

/**
 * Header profile button + dropdown. Reads the signed-in user from AuthContext (no extra state).
 * Only lists actions backed by real routes; there is no profile page, so the identity block
 * at the top of the menu is the user's details.
 */
export function ProfileMenu() {
  const { user, isAdmin } = useAuth()
  const signOut = useSignOut()
  if (!user) return null

  const role = ROLE_TITLE[user.role]
  return (
    <Popover
      label={`Account menu for ${user.name}, ${role}`}
      className="profile-trigger"
      panelClassName="profile-panel"
      haspopup="menu"
      trigger={
        <>
          <Avatar name={user.name} />
          <span className="profile-text">
            <span className="profile-name">{user.name}</span>
            <span className="profile-role">{role}</span>
          </span>
          <ChevronDown size={16} className="profile-chevron" aria-hidden />
        </>
      }
    >
      {(close) => (
        <MenuPanel>
          <div className="profile-card">
            <Avatar name={user.name} size="lg" />
            <div style={{ minWidth: 0 }}>
              <div className="profile-card-name">{user.name}</div>
              <div className="profile-card-role">
                {role}
                {isAdmin && <span className="profile-chip">Admin</span>}
              </div>
              <div className="profile-card-email">{user.email}</div>
            </div>
          </div>
          <div className="menu-sep" />
          <div role="menu" aria-label="Account">
            <Link role="menuitem" className="menu-item" to={isAdmin ? `/leads?ownerId=${user.id}` : '/leads'} onClick={close}>
              <Users size={16} aria-hidden /> My leads
            </Link>
            <Link role="menuitem" className="menu-item" to="/follow-ups" onClick={close}>
              <CalendarCheck2 size={16} aria-hidden /> {isAdmin ? 'Team follow-ups' : 'My follow-ups'}
            </Link>
            <div className="menu-sep" role="separator" />
            <button role="menuitem" className="menu-item danger" onClick={() => { close(); signOut() }}>
              <LogOut size={16} aria-hidden /> Sign out
            </button>
          </div>
        </MenuPanel>
      )}
    </Popover>
  )
}

/**
 * Moves focus into the menu when it opens and supports Arrow/Home/End navigation
 * (WAI-ARIA menu pattern). Escape and outside-click closing are handled by Popover.
 */
function MenuPanel({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const items = () => Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])

  useEffect(() => { items()[0]?.focus() }, [])

  function onKeyDown(e: React.KeyboardEvent) {
    const list = items()
    const i = list.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => { e.preventDefault(); list[(n + list.length) % list.length]?.focus() }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(list.length - 1)
  }

  return <div ref={ref} onKeyDown={onKeyDown}>{children}</div>
}
