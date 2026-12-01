import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { api } from '../api/client'
import type { FollowUp } from '../api/types'
import { Sidebar } from './Sidebar'
import { Header } from './Header'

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
        <Sidebar attentionCount={attention.length} collapsed={collapsed}
          onToggleCollapse={toggleCollapsed} onClose={() => setNavOpen(false)} />
        <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden />
        <div className="main">
          <Header attention={attention} onOpenNav={() => setNavOpen(true)} />
          {/* key restarts the subtle page-in transition on route change */}
          <main id="main" className="content" key={location.pathname}>
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}
