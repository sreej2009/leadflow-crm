import { useEffect, useState } from 'react'
import { AlertCircle } from 'lucide-react'
import { ApiError, api } from '../api/client'
import type { Lead, LeadInput, LeadSource, User } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { SOURCES, SOURCE_LABEL } from '../lib/format'
import { Modal } from './Modal'
import { useToast } from './Toast'

interface FormState {
  name: string
  company: string
  email: string
  phone: string
  source: LeadSource
  expectedValue: string
  ownerId: string
}

const EMPTY: FormState = { name: '', company: '', email: '', phone: '', source: 'WEBSITE', expectedValue: '', ownerId: '' }

/** Light client-side checks for fast feedback. The backend re-validates everything. */
function validate(f: FormState) {
  const errors: Record<string, string> = {}
  if (!f.name.trim()) errors.name = 'Name is required'
  if (!f.company.trim()) errors.company = 'Company is required'
  if (!f.email.trim()) errors.email = 'Email is required'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) errors.email = 'Enter a valid email address'
  if (f.expectedValue.trim() === '') errors.expectedValue = 'Expected deal value is required'
  else if (Number.isNaN(Number(f.expectedValue)) || Number(f.expectedValue) < 0) errors.expectedValue = 'Enter a positive amount'
  return errors
}

export function LeadFormModal({ open, lead, users, onClose, onSaved }: {
  open: boolean
  lead?: Lead | null
  users?: User[]
  onClose: () => void
  onSaved: (lead: Lead) => void
}) {
  const { user, isAdmin } = useAuth()
  const toast = useToast()
  const editing = !!lead
  const [form, setForm] = useState<FormState>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setErrors({})
    setFormError(null)
    setForm(lead ? {
      name: lead.name,
      company: lead.company,
      email: lead.email,
      phone: lead.phone ?? '',
      source: lead.source,
      expectedValue: String(lead.expectedValue),
      ownerId: String(lead.owner.id),
    } : { ...EMPTY, ownerId: user ? String(user.id) : '' })
  }, [open, lead, user])

  const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    if (errors[key]) setErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  async function submit() {
    const clientErrors = validate(form)
    setErrors(clientErrors)
    if (Object.keys(clientErrors).length) return

    const input: LeadInput = {
      name: form.name.trim(),
      company: form.company.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      source: form.source,
      expectedValue: Number(form.expectedValue),
      ...(!editing && isAdmin && form.ownerId ? { ownerId: Number(form.ownerId) } : {}),
    }
    setSaving(true)
    setFormError(null)
    try {
      const saved = editing ? await api.updateLead(lead!.id, input) : await api.createLead(input)
      toast.success(editing ? 'Lead updated' : `${saved.name} added to your pipeline`)
      onSaved(saved)
    } catch (e) {
      const err = e as ApiError
      setErrors(err.fieldErrors ?? {})
      if (err.status === 409) setErrors({ email: err.message })
      else setFormError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const field = (key: keyof FormState, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, required = true) => (
    <div className="field">
      <label htmlFor={`lead-${key}`}>{label}{required && <span className="req" aria-hidden>*</span>}</label>
      <input
        id={`lead-${key}`}
        className="input"
        value={form[key]}
        onChange={set(key)}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `lead-${key}-err` : undefined}
        aria-required={required}
        {...props}
      />
      {errors[key] && <span className="error" id={`lead-${key}-err`}><AlertCircle size={13} />{errors[key]}</span>}
    </div>
  )

  return (
    <Modal
      open={open}
      title={editing ? 'Edit lead' : 'Add lead'}
      description={editing ? 'Update contact details and deal information.' : 'New leads start in the New stage.'}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving && <span className="spinner" aria-hidden />}
            {editing ? 'Save changes' : 'Add lead'}
          </button>
        </>
      }
    >
      {formError && <div className="alert" role="alert"><AlertCircle size={16} />{formError}</div>}
      <div className="form-grid">
        {field('name', 'Full name', { autoFocus: true, placeholder: 'Jane Cooper', autoComplete: 'off' })}
        {field('company', 'Company', { placeholder: 'Acme Inc.', autoComplete: 'off' })}
        {field('email', 'Email', { type: 'email', placeholder: 'jane@acme.com', autoComplete: 'off' })}
        {field('phone', 'Phone', { type: 'tel', placeholder: '+1 555 0100', autoComplete: 'off' }, false)}
        <div className="field">
          <label htmlFor="lead-source">Source<span className="req" aria-hidden>*</span></label>
          <select id="lead-source" className="select" value={form.source} onChange={set('source')}>
            {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="lead-expectedValue">Expected deal value<span className="req" aria-hidden>*</span></label>
          <div className="input-affix">
            <span className="affix" aria-hidden>₹</span>
            <input
              id="lead-expectedValue"
              className="input num"
              inputMode="decimal"
              type="number"
              min={0}
              step="any"
              placeholder="0"
              value={form.expectedValue}
              onChange={set('expectedValue')}
              aria-invalid={!!errors.expectedValue}
              aria-describedby={errors.expectedValue ? 'lead-expectedValue-err' : 'lead-expectedValue-hint'}
            />
          </div>
          {errors.expectedValue
            ? <span className="error" id="lead-expectedValue-err"><AlertCircle size={13} />{errors.expectedValue}</span>
            : <span className="hint" id="lead-expectedValue-hint">Must be greater than 0 to mark as Won.</span>}
        </div>
        {!editing && isAdmin && users && (
          <div className="field span-2">
            <label htmlFor="lead-owner">Owner</label>
            <select id="lead-owner" className="select" value={form.ownerId} onChange={set('ownerId')}>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}{u.role === 'ADMIN' ? ' (Admin)' : ''}</option>
              ))}
            </select>
          </div>
        )}
      </div>
    </Modal>
  )
}
