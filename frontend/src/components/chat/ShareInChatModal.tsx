import { useEffect, useState } from 'react'
import { AlertCircle, Lock } from 'lucide-react'
import { api, type ApiError } from '../../api/client'
import type { ShareTarget } from '../../api/types'
import { ROLE_TITLE } from '../../lib/user'
import { Modal } from '../Modal'
import { useToast } from '../Toast'
import { Avatar, Skeleton } from '../ui'

/**
 * Share a lead or project card with a teammate in internal team chat (not WhatsApp).
 * Teammates who aren't allowed to open the record are shown but can't be picked; the server
 * checks the same rule again when sharing.
 */
export function ShareInChatModal({ open, onClose, leadId, projectId, title }: {
  open: boolean
  onClose: () => void
  leadId?: number
  projectId?: number
  /** What is being shared, e.g. "Bluebird Media". */
  title: string
}) {
  const toast = useToast()
  const [targets, setTargets] = useState<ShareTarget[] | null>(null)
  const [recipient, setRecipient] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setTargets(null); setRecipient(null); setNote(''); setError(null)
    api.chatShareTargets({ leadId, projectId })
      .then((t) => {
        setTargets(t)
        const allowed = t.filter((x) => x.canView)
        if (allowed.length === 1) setRecipient(allowed[0].user.id)
      })
      .catch((e: ApiError) => setError(e.message))
  }, [open, leadId, projectId])

  async function submit() {
    if (!recipient) return
    setSaving(true)
    setError(null)
    try {
      await api.chatShare({ recipientId: recipient, leadId, projectId, note: note.trim() || undefined })
      const name = targets?.find((t) => t.user.id === recipient)?.user.name ?? 'teammate'
      toast.success(`Shared with ${name} in Messages`)
      onClose()
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  const kind = projectId ? 'project' : 'lead'
  return (
    <Modal open={open} size="sm" title="Share in team chat" onClose={onClose} onSubmit={submit}
      description={<>Send <strong>{title}</strong> as a {kind} card to a teammate in LeadFlow Messages.</>}
      footer={<>
        <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={saving || !recipient}>
          {saving && <span className="spinner" aria-hidden />} Share
        </button>
      </>}>
      {error && <div className="alert" role="alert"><AlertCircle size={16} />{error}</div>}
      <fieldset className="share-targets">
        <legend className="label">Teammate</legend>
        {!targets ? <><Skeleton h={48} /><Skeleton h={48} /></> : targets.map((t) => (
          <label key={t.user.id} className={`share-target${t.canView ? '' : ' disabled'}${recipient === t.user.id ? ' on' : ''}`}
            title={t.canView ? undefined : `${t.user.name} can't view this ${kind}`}>
            <input type="radio" name="share-recipient" value={t.user.id} disabled={!t.canView}
              checked={recipient === t.user.id} onChange={() => setRecipient(t.user.id)} />
            <Avatar name={t.user.name} />
            <span className="share-target-text">
              <strong>{t.user.name}</strong>
              <span>{t.canView ? ROLE_TITLE[t.user.role] : `No access to this ${kind}`}</span>
            </span>
            {!t.canView && <Lock size={14} className="share-lock" aria-hidden />}
          </label>
        ))}
      </fieldset>
      <div className="field" style={{ marginTop: 14 }}>
        <label className="label" htmlFor="share-note">Note <span className="muted">(optional)</span></label>
        <textarea id="share-note" className="input textarea" maxLength={500} rows={3}
          placeholder="e.g. Can you join the pricing call on Thursday?" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
    </Modal>
  )
}
