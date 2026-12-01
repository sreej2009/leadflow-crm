import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { api } from '../../api/client'
import type { ApiError } from '../../api/client'
import type { Lead } from '../../api/types'
import { useUsers } from '../../lib/useUsers'
import { ROLE_TITLE } from '../../lib/user'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Person } from '../ui'

/**
 * Admin-only owner change. Saves through PATCH /leads/{id}/owner; the backend re-checks the admin
 * role and moves the previous owner's open follow-ups to the new owner.
 */
export function ReassignModal({ open, lead, openFollowUpsForOwner, onClose, onSaved }: {
  open: boolean
  lead: Lead
  openFollowUpsForOwner: number
  onClose: () => void
  onSaved: (l: Lead) => void
}) {
  const users = useUsers()
  const toast = useToast()
  const [ownerId, setOwnerId] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { if (open) { setOwnerId(''); setError(null) } }, [open])

  const candidates = users.filter((u) => u.id !== lead.owner.id)
  const newOwner = users.find((u) => String(u.id) === ownerId)

  async function submit() {
    if (!ownerId) { setError('Choose the new owner.'); return }
    setSaving(true)
    try {
      const updated = await api.reassign(lead.id, Number(ownerId))
      toast.success(`${lead.company} reassigned to ${updated.owner.name}`)
      onSaved(updated)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} size="sm" title="Reassign lead" onClose={onClose} onSubmit={submit}
      description={<>Change who owns <strong>{lead.company}</strong>.</>}
      footer={<>
        <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving || !ownerId}>
          {saving && <span className="spinner" aria-hidden />} Reassign Lead
        </button>
      </>}>
      {error && <div className="alert" role="alert"><AlertCircle size={16} />{error}</div>}
      <div className="reassign-owner">
        <span className="label">Current owner</span>
        <div className="reassign-current">
          <Person user={lead.owner} />
          <span className="role-chip">{ROLE_TITLE[lead.owner.role]}</span>
        </div>
      </div>
      <div className="field">
        <label htmlFor="reassign-owner">New owner</label>
        <select id="reassign-owner" className="select" value={ownerId} autoFocus
          onChange={(e) => { setOwnerId(e.target.value); setError(null) }} aria-invalid={!!error && !ownerId}>
          <option value="">Select a team member…</option>
          {candidates.map((u) => <option key={u.id} value={u.id}>{u.name} · {ROLE_TITLE[u.role]}</option>)}
        </select>
      </div>
      {openFollowUpsForOwner > 0 && (
        <p className="reassign-note">
          {openFollowUpsForOwner} open follow-up{openFollowUpsForOwner === 1 ? '' : 's'} assigned to {lead.owner.name} will
          move to {newOwner ? newOwner.name : 'the new owner'}.
        </p>
      )}
    </Modal>
  )
}
