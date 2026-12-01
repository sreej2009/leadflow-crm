import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import type { ApiError } from '../api/client'
import { api } from '../api/client'
import type { Lead, LeadStage } from '../api/types'
import { STAGE_LABEL, money } from '../lib/format'
import { Modal } from './Modal'
import { useToast } from './Toast'

/**
 * Confirmation for terminal moves. Lost asks for a reason; Won confirms the value.
 * Both are final, so we make the user confirm explicitly.
 */
export function StageChangeDialog({ lead, target, onClose, onChanged }: {
  lead: Lead | null
  target: LeadStage | null
  onClose: () => void
  onChanged: (lead: Lead) => void
}) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const open = !!lead && !!target

  useEffect(() => {
    if (open) { setReason(''); setError(null) }
  }, [open])

  async function submit() {
    if (!lead || !target) return
    if (target === 'LOST' && !reason.trim()) {
      setError('Please enter a reason for losing this lead.')
      return
    }
    setSaving(true)
    try {
      const updated = await api.changeStage(lead.id, target, target === 'LOST' ? reason.trim() : undefined)
      toast.success(`${updated.name} marked as ${STAGE_LABEL[target]}`)
      onChanged(updated)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setSaving(false)
    }
  }

  const isLost = target === 'LOST'
  return (
    <Modal
      open={open}
      size="sm"
      title={isLost ? 'Mark lead as Lost' : 'Mark deal as Won'}
      description={isLost
        ? <>This closes <strong>{lead?.name}</strong>. Lost is a final stage and can’t be changed later.</>
        : <>Close <strong>{lead?.name}</strong> as won for <strong>{lead ? money(lead.expectedValue) : ''}</strong>? Won is a final stage.</>}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className={`btn ${isLost ? 'btn-danger' : 'btn-success'}`} disabled={saving}>
            {saving && <span className="spinner" aria-hidden />}
            {isLost ? 'Mark as Lost' : 'Mark as Won'}
          </button>
        </>
      }
    >
      {isLost ? (
        <div className="field">
          <label htmlFor="lost-reason">Reason<span className="req" aria-hidden>*</span></label>
          <textarea
            id="lost-reason"
            className="textarea"
            autoFocus
            maxLength={1000}
            placeholder="e.g. Chose a competitor, no budget this year…"
            value={reason}
            onChange={(e) => { setReason(e.target.value); setError(null) }}
            aria-invalid={!!error}
            aria-describedby={error ? 'lost-reason-err' : undefined}
          />
          {error && <span className="error" id="lost-reason-err"><AlertCircle size={13} />{error}</span>}
        </div>
      ) : (
        error && <div className="alert" role="alert"><AlertCircle size={16} />{error}</div>
      )}
    </Modal>
  )
}
