import { Link, NavLink } from 'react-router-dom'
import { CalendarCheck2, ChevronLeft, Columns3, FolderKanban, LayoutDashboard, MessagesSquare, TrendingUp, Users, X, type LucideIcon } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { UserMenu } from './UserMenu'

export interface NavEntry {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

// Only routes that exist. Add Reports/Team/Settings here once those pages are built.
// eslint-disable-next-line react-refresh/only-export-components
export const NAV: NavEntry[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/leads', label: 'Leads', icon: Users },
  { to: '/pipeline', label: 'Pipeline', icon: Columns3 },
  { to: '/follow-ups', label: 'Follow-ups', icon: CalendarCheck2 },
  { to: '/projects', label: 'Projects', icon: FolderKanban },
  { to: '/messages', label: 'Messages', icon: MessagesSquare },
]

export function NavItem({ entry, badge, badgeLabel = 'need attention', collapsed }: { entry: NavEntry; badge?: number; badgeLabel?: string; collapsed?: boolean }) {
  const Icon = entry.icon
  return (
    <NavLink to={entry.to} end={entry.end} className="nav-link" title={collapsed ? entry.label : undefined}>
      <Icon size={19} strokeWidth={1.9} aria-hidden />
      <span className="nav-text">{entry.label}</span>
      {!!badge && <span className="nav-count" aria-label={`${badge} ${badgeLabel}`}>{badge}</span>}
    </NavLink>
  )
}

export function Logo() {
  return (
    <Link to="/" className="brand" aria-label="LeadFlow home">
      <span className="brand-mark"><TrendingUp size={17} strokeWidth={2.6} /></span>
      <span className="brand-text">LeadFlow</span>
    </Link>
  )
}

export function Sidebar({ attentionCount, unreadMessages, collapsed, onToggleCollapse, onClose }: {
  attentionCount: number
  unreadMessages: number
  collapsed: boolean
  onToggleCollapse: () => void
  onClose: () => void
}) {
  const { isAdmin } = useAuth()
  return (
    <aside className="sidebar" aria-label="Primary">
      <div className="sidebar-head">
        <Logo />
        {/* Mobile drawer only */}
        <button className="sidebar-close" onClick={onClose} aria-label="Close navigation">
          <X size={18} />
        </button>
      </div>
      {/* Desktop/tablet only: collapse to an icon rail and back */}
      <button
        className="sidebar-collapse"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        aria-expanded={!collapsed}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        <ChevronLeft size={15} strokeWidth={2.4} />
      </button>
      <nav className="nav" aria-label="Main">
        <div className="nav-label">Menu</div>
        {NAV.map((entry) => (
          <NavItem key={entry.to} entry={entry} collapsed={collapsed}
            badge={entry.to === '/follow-ups' ? attentionCount : entry.to === '/messages' ? unreadMessages : undefined}
            badgeLabel={entry.to === '/messages' ? 'unread messages' : undefined} />
        ))}
      </nav>
      <div className="sidebar-foot">
        <div className="sidebar-scope">{isAdmin ? 'Viewing the whole team' : 'Showing your leads only'}</div>
        <UserMenu />
      </div>
    </aside>
  )
}
