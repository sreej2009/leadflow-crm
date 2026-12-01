import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type { ApiError } from '../../api/client'
import { Modal } from '../Modal'

/** Name + "default view" form, used both to save a new view and to rename/edit an existing one. */
export function SaveViewDialog({ open, mode, initialName, initialDefault, summary, onClose, onSubmit }: {
  open: boolean
  mode: 'create' | 'edit'
  initialName?: string
  initialDefault?: boolean
  summary?: string
  onClose: () => void
  onSubmit: (name: string, isDefault: boolean) => Promise<void>
}) {
  const [name, setName] = useState('')
  const [isDefault, setIsDefault] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName(initialName ?? '')
    setIsDefault(initialDefault ?? false)
    setError(null)
  }, [open, initialName, initialDefault])

  async function submit() {
    if (!name.trim()) { setError('Give this view a name.'); return }
    setSaving(true)
    try {
      await onSubmit(name.trim(), isDefault)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      size="sm"
      title={mode === 'create' ? 'Save view' : 'Edit view'}
      description={mode === 'create' ? summary : 'Rename this view or make it your default.'}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner" aria-hidden />} Save
          </button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="view-name">View name</label>
        <input id="view-name" className="input" autoFocus maxLength={80} placeholder="e.g. Qualified high-value leads"
          value={name} onChange={(e) => { setName(e.target.value); setError(null) }}
          aria-invalid={!!error} aria-describedby={error ? 'view-name-err' : undefined} />
        {error && <span className="error" id="view-name-err"><AlertCircle size={13} />{error}</span>}
      </div>
      <label className="checkbox-row">
        <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
        <span>
          Make this my default view
          <small>Opens automatically when you visit Leads.</small>
        </span>
      </label>
    </Modal>
  )
}
