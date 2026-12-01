import { useState } from 'react'
import { ArrowDown, ArrowUp, Columns3, GripVertical, Lock, RotateCcw } from 'lucide-react'
import { Popover } from '../Popover'
import {
  DEFAULT_LAYOUT, columnById, isDefaultLayout, type ColumnLayout, type LeadColumnId,
} from '../../lib/leadColumns'

/**
 * Show/hide and reorder the Leads table columns. Drag a row (mouse) or use the arrow buttons
 * (keyboard/touch). Changes apply immediately and are remembered for this user in this browser.
 */
export function ColumnsMenu({ layout, onChange }: { layout: ColumnLayout; onChange: (l: ColumnLayout) => void }) {
  const [dragging, setDragging] = useState<LeadColumnId | null>(null)
  const [over, setOver] = useState<LeadColumnId | null>(null)
  const visibleCount = layout.order.length - layout.hidden.length

  function move(id: LeadColumnId, to: number) {
    const order = layout.order.filter((x) => x !== id)
    order.splice(Math.max(0, Math.min(order.length, to)), 0, id)
    onChange({ ...layout, order })
  }

  function toggle(id: LeadColumnId) {
    const hidden = layout.hidden.includes(id) ? layout.hidden.filter((x) => x !== id) : [...layout.hidden, id]
    onChange({ ...layout, hidden })
  }

  return (
    <Popover
      label="Choose and order columns"
      className="btn toolbar-btn"
      panelClassName="columns-panel"
      trigger={<><Columns3 size={16} aria-hidden /> Columns <span className="columns-count">{visibleCount}</span></>}
    >
      {() => (
        <div className="columns-menu">
          <div className="columns-head">
            <strong>Table columns</strong>
            <span>Drag to reorder · tick to show</span>
          </div>
          <ol className="columns-list" aria-label="Columns in display order">
            {layout.order.map((id, i) => {
              const col = columnById(id)
              const shown = !layout.hidden.includes(id)
              return (
                <li key={id}
                  className={`columns-item${dragging === id ? ' dragging' : ''}${over === id && dragging !== id ? ' over' : ''}`}
                  draggable
                  onDragStart={(e) => { setDragging(id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id) }}
                  onDragOver={(e) => { e.preventDefault(); setOver(id) }}
                  onDragLeave={() => setOver((o) => (o === id ? null : o))}
                  onDrop={(e) => { e.preventDefault(); if (dragging) move(dragging, layout.order.indexOf(id)); setDragging(null); setOver(null) }}
                  onDragEnd={() => { setDragging(null); setOver(null) }}>
                  <GripVertical size={14} className="columns-grip" aria-hidden />
                  <label className="columns-check">
                    <input type="checkbox" checked={shown} disabled={col.locked} onChange={() => toggle(id)} />
                    <span className={shown ? '' : 'off'}>{col.label}</span>
                    {col.locked && <Lock size={11} className="columns-lock" aria-label="Always shown" />}
                  </label>
                  <span className="columns-pos num" aria-hidden>{i + 1}</span>
                  <button type="button" className="btn btn-ghost btn-icon columns-move" disabled={i === 0}
                    onClick={() => move(id, i - 1)} aria-label={`Move ${col.label} up`}><ArrowUp size={13} /></button>
                  <button type="button" className="btn btn-ghost btn-icon columns-move" disabled={i === layout.order.length - 1}
                    onClick={() => move(id, i + 1)} aria-label={`Move ${col.label} down`}><ArrowDown size={13} /></button>
                </li>
              )
            })}
          </ol>
          <div className="columns-foot">
            <span>Saved for you on this browser</span>
            <button type="button" className="btn btn-sm" disabled={isDefaultLayout(layout)} onClick={() => onChange(DEFAULT_LAYOUT)}>
              <RotateCcw size={13} aria-hidden /> Reset to default
            </button>
          </div>
        </div>
      )}
    </Popover>
  )
}
