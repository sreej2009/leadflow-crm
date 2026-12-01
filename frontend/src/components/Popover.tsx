import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/**
 * A small disclosure menu: button toggles a panel; closes on outside click, Escape, scroll or
 * resize, and returns focus to the trigger on Escape.
 *
 * The panel is positioned with `position: fixed` from the trigger's on-screen rect, so it is
 * never clipped by scrollable ancestors (table wrappers, pipeline columns, the main scroller).
 */
export function Popover({ trigger, label, children, className, placement = 'down', panelClassName, haspopup = 'true' }: {
  trigger: ReactNode
  label: string
  children: (close: () => void) => ReactNode
  className?: string
  placement?: 'down' | 'up'
  /** Extra class for the panel (e.g. a wider profile menu). */
  panelClassName?: string
  /** 'menu' when the panel is an ARIA menu (role="menu" with menuitems). */
  haspopup?: 'true' | 'menu' | 'dialog'
}) {
  const [pos, setPos] = useState<CSSProperties | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const open = pos !== null

  function toggle() {
    if (open) { setPos(null); return }
    const r = btnRef.current!.getBoundingClientRect()
    const right = Math.max(8, window.innerWidth - r.right)
    // A downward menu near the bottom of the viewport flips up so it never opens off-screen.
    const below = window.innerHeight - r.bottom
    const flip = placement === 'down' && below < 280 && r.top > below
    setPos(placement === 'up'
      ? { position: 'fixed', left: r.left, width: Math.max(r.width, 240), bottom: window.innerHeight - r.top + 8, top: 'auto', right: 'auto' }
      : flip
        ? { position: 'fixed', bottom: window.innerHeight - r.top + 6, right, top: 'auto', left: 'auto', maxHeight: r.top - 16, overflowY: 'auto' }
        : { position: 'fixed', top: r.bottom + 6, right, left: 'auto', bottom: 'auto', maxHeight: below - 16, overflowY: 'auto' })
  }

  useEffect(() => {
    if (!open) return
    const close = () => setPos(null)
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        btnRef.current?.focus()
      }
    }
    const onScroll = (e: Event) => {
      // Ignore scrolling inside the panel itself (e.g. a long notifications list).
      if (!wrapRef.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  return (
    <div className="popover-anchor" ref={wrapRef}>
      <button
        ref={btnRef}
        type="button"
        className={className ?? 'btn btn-ghost btn-icon'}
        aria-label={label}
        aria-expanded={open}
        aria-haspopup={haspopup}
        onClick={(e) => { e.stopPropagation(); toggle() }}
      >
        {trigger}
      </button>
      {open && (
        <div className={`popover${placement === 'up' ? ' popover-up' : ''}${panelClassName ? ` ${panelClassName}` : ''}`}
          style={pos} onClick={(e) => e.stopPropagation()}>
          {children(() => setPos(null))}
        </div>
      )}
    </div>
  )
}
