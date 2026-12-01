import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { api } from '../api/client'
import type { FollowUp } from '../api/types'
import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { CHAT_READ_EVENT } from '../lib/chat'

const UNREAD_POLL_MS = 15_000

/**
 * Authenticated layout: lavender page > rounded workspace frame > sidebar + scrolling main.
 * Owns the "needs attention" follow-ups so the sidebar badge and the bell stay in sync.
 */
// Collapsed/expanded sidebar is a per-browser preference; storage can be unavailable, so never throw.
const COLLAPSE_KEY = 'leadflow.sidebarCollapsed'
function readCollapsed() {
  try { return localStorage.getItem(COLLAPSE_KEY) === '1' } catch { return false }
}
function writeCollapsed(value: boolean) {
  try { localStorage.setItem(COLLAPSE_KEY, value ? '1' : '0') } catch { /* ignore */ }
}

export function AppShell() {
  const location = useLocation()
  const [navOpen, setNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [attention, setAttention] = useState<FollowUp[]>([])
  const [unread, setUnread] = useState(0)

  function toggleCollapsed() {
    setCollapsed((c) => {
      writeCollapsed(!c)
      return !c
    })
  }

  // Refresh overdue + due-today follow-ups on navigation; close the mobile drawer.
  useEffect(() => {
    setNavOpen(false)
    api.followUps()
      .then((all) => setAttention(all.filter((f) => f.status === 'OVERDUE' || f.status === 'DUE_TODAY')))
      .catch(() => {})
  }, [location.pathname])

  // Unread team-chat messages for the sidebar badge: on navigation, every 15s while visible, and right
  // after the Messages page marks a conversation read.
  useEffect(() => {
    const refresh = () => { api.chatUnread().then((r) => setUnread(r.count)).catch(() => {}) }
    refresh()
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') refresh() }, UNREAD_POLL_MS)
    window.addEventListener(CHAT_READ_EVENT, refresh)
    return () => { window.clearInterval(id); window.removeEventListener(CHAT_READ_EVENT, refresh) }
  }, [location.pathname])

  useEffect(() => {
    if (!navOpen) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setNavOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [navOpen])

  return (
    <div className={`shell${navOpen ? ' nav-open' : ''}${collapsed ? ' sidebar-collapsed' : ''}`}>
      <a href="#main" className="sr-only">Skip to content</a>
      <div className="app-frame">
        <Sidebar attentionCount={attention.length} unreadMessages={unread} collapsed={collapsed}
          onToggleCollapse={toggleCollapsed} onClose={() => setNavOpen(false)} />
        <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden />
        <div className="main">
          <Header attention={attention} onOpenNav={() => setNavOpen(true)} />
          {/* key restarts the subtle page-in transition on route change */}
          <main id="main" className={`content${location.pathname.startsWith('/messages') ? ' content-chat' : ''}`}
            key={location.pathname.startsWith('/messages') ? '/messages' : location.pathname}>
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}
