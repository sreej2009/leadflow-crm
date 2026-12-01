import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Menu } from 'lucide-react'
import type { FollowUp } from '../api/types'
import { NAV } from './Sidebar'
import { NotificationButton } from './NotificationButton'
import { ProfileMenu } from './ProfileMenu'

function pageContext(pathname: string): { section: string; href: string; detail?: string } {
  if (pathname.startsWith('/leads/')) return { section: 'Leads', href: '/leads', detail: 'Lead details' }
  const item = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)))
  return { section: item?.label ?? 'LeadFlow', href: item?.to ?? '/' }
}

function HeaderDate() {
  const now = new Date()
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' })
  const full = now.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
  const compact = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  return (
    <time className="header-date" dateTime={now.toISOString().slice(0, 10)}>
      <span className="header-date-full">
        <strong>{weekday}</strong>
        <span>{full}</span>
      </span>
      <span className="header-date-compact" aria-hidden>{compact}</span>
    </time>
  )
}

export function Header({ attention, onOpenNav }: { attention: FollowUp[]; onOpenNav: () => void }) {
  const { pathname } = useLocation()
  const ctx = pageContext(pathname)

  return (
    <header className="topbar">
      <button className="header-icon-btn menu-toggle" onClick={onOpenNav} aria-label="Open navigation">
        <Menu size={18} />
      </button>
      <nav className="topbar-context" aria-label="Breadcrumb">
        {ctx.detail ? (
          <>
            <Link to={ctx.href}>{ctx.section}</Link>
            <ChevronRight size={14} aria-hidden />
            <strong>{ctx.detail}</strong>
          </>
        ) : (
          <strong>{ctx.section}</strong>
        )}
      </nav>
      <div className="topbar-actions">
        <HeaderDate />
        <span className="header-sep" aria-hidden />
        <NotificationButton items={attention} />
        <ProfileMenu />
      </div>
    </header>
  )
}
