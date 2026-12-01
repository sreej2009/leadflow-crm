import { Bookmark, BookmarkPlus, Check, ChevronDown, Layers, Pencil, Star, Trash2 } from 'lucide-react'
import type { SavedView } from '../../api/types'
import { SYSTEM_VIEWS, type SystemView } from '../../lib/leadFilters'
import { Popover } from '../Popover'

/**
 * Dropdown with the user's saved views (apply / edit / delete, stored via /api/saved-views),
 * a "Save current filters" shortcut, and the built-in system views.
 */
export function SavedViewsMenu({ views, loading, activeView, isAdmin, canSave, onSaveCurrent, onApplySaved, onApplySystem, onEdit, onDelete }: {
  views: SavedView[]
  loading: boolean
  activeView: string | null
  isAdmin: boolean
  /** True when there are filters worth saving. */
  canSave: boolean
  onSaveCurrent: () => void
  onApplySaved: (v: SavedView) => void
  onApplySystem: (v: SystemView) => void
  onEdit: (v: SavedView) => void
  onDelete: (v: SavedView) => void
}) {
  const systemViews = SYSTEM_VIEWS.filter((v) => isAdmin || !v.adminOnly)
  const activeName = activeView
    ? views.find((v) => `saved:${v.id}` === activeView)?.name ?? systemViews.find((v) => `system:${v.id}` === activeView)?.name
    : undefined

  return (
    <Popover
      label={activeName ? `Saved views, current view ${activeName}` : 'Saved views'}
      className={`btn toolbar-btn views-btn${activeName ? ' has-view' : ''}`}
      panelClassName="views-panel"
      trigger={
        <>
          <Layers size={16} aria-hidden />
          <span className="views-btn-label">{activeName ?? 'Saved Views'}</span>
          <ChevronDown size={15} aria-hidden />
        </>
      }
    >
      {(close) => (
        <>
          <button type="button" className="views-save" disabled={!canSave}
            onClick={() => { close(); onSaveCurrent() }}
            title={canSave ? undefined : 'Apply a search or filter first'}>
            <BookmarkPlus size={15} aria-hidden />
            <span>Save current filters<small>{canSave ? 'Keep this filter set as a view' : 'Apply a search or filter first'}</small></span>
          </button>
          <div className="menu-sep" />
          <div className="views-section-title">My views</div>
          {loading ? (
            <p className="views-empty">Loading…</p>
          ) : views.length === 0 ? (
            <p className="views-empty">No saved views yet.</p>
          ) : (
            <ul className="views-list">
              {views.map((v) => {
                const active = activeView === `saved:${v.id}`
                return (
                  <li key={v.id} className={`view-item${active ? ' active' : ''}`}>
                    <button type="button" className="view-apply" onClick={() => { close(); onApplySaved(v) }}>
                      {active ? <Check size={15} aria-hidden /> : <Bookmark size={15} aria-hidden />}
                      <span className="view-name">{v.name}</span>
                      {v.isDefault && <span className="view-default"><Star size={11} aria-hidden /> Default</span>}
                    </button>
                    <span className="view-actions">
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`Edit view ${v.name}`}
                        onClick={() => { close(); onEdit(v) }}><Pencil size={14} /></button>
                      <button type="button" className="btn btn-ghost btn-icon btn-sm" aria-label={`Delete view ${v.name}`}
                        onClick={() => { close(); onDelete(v) }}><Trash2 size={14} /></button>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          <div className="menu-sep" />
          <div className="views-section-title">System views</div>
          <ul className="views-list">
            {systemViews.map((v) => {
              const active = activeView === `system:${v.id}`
              return (
                <li key={v.id} className={`view-item${active ? ' active' : ''}`}>
                  <button type="button" className="view-apply" onClick={() => { close(); onApplySystem(v) }}>
                    {active ? <Check size={15} aria-hidden /> : <Layers size={15} aria-hidden />}
                    <span className="view-name">{v.name}<small>{v.description}</small></span>
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Popover>
  )
}
