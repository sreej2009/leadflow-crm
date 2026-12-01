import type { ReactNode } from 'react'

/**
 * Standard content card: optional header (title, subtitle, action) and a padded body.
 * Pass `bodyless` when the children manage their own padding (tables, lists).
 */
export function Card({ title, subtitle, action, children, bodyless, className, id }: {
  title?: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  children?: ReactNode
  bodyless?: boolean
  className?: string
  id?: string
}) {
  const titleId = id ? `${id}-title` : undefined
  return (
    <section className={`card${className ? ` ${className}` : ''}`} aria-labelledby={titleId}>
      {(title || action) && (
        <div className="card-header">
          <div style={{ minWidth: 0 }}>
            {title && <h2 className="card-title" id={titleId}>{title}</h2>}
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {bodyless ? children : <div className="card-body">{children}</div>}
    </section>
  )
}
