import { AlertCircle, X } from 'lucide-react'
import type { FilterCondition, FilterField, FilterOperator } from '../../api/types'
import { needsValue } from '../../lib/leadFilters'

/** One "[field] [operator] [value]" row. Inputs adapt to the field type reported by the backend. */
export function ConditionRow({ index, condition, fields, error, onChange, onRemove }: {
  index: number
  condition: FilterCondition
  fields: FilterField[]
  error?: string
  onChange: (c: FilterCondition) => void
  onRemove: () => void
}) {
  const field = fields.find((f) => f.field === condition.field) ?? fields[0]
  const id = `cond-${index}`

  function changeField(fieldId: string) {
    const next = fields.find((f) => f.field === fieldId)
    if (!next) return
    // A new field may not support the old operator or value, so start fresh.
    onChange({ field: next.field, operator: next.operators[0].value, value: '', value2: '' })
  }

  function changeOperator(op: FilterOperator) {
    onChange({
      ...condition,
      operator: op,
      value: needsValue(op) ? condition.value : '',
      value2: op === 'BETWEEN' ? condition.value2 : '',
    })
  }

  return (
    <div className={`cond-row${error ? ' has-error' : ''}`} role="group" aria-label={`Condition ${index + 1}`}>
      <div className="cond-grid">
        <label className="sr-only" htmlFor={`${id}-field`}>Field</label>
        <select id={`${id}-field`} className="select cond-field" value={field?.field ?? ''} onChange={(e) => changeField(e.target.value)}>
          {fields.map((f) => <option key={f.field} value={f.field}>{f.label}</option>)}
        </select>

        <label className="sr-only" htmlFor={`${id}-op`}>Operator</label>
        <select id={`${id}-op`} className="select cond-op" value={condition.operator}
          onChange={(e) => changeOperator(e.target.value as FilterOperator)}>
          {field?.operators.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>

        <div className="cond-value">
          {!needsValue(condition.operator) ? (
            <span className="cond-novalue">No value needed</span>
          ) : condition.operator === 'BETWEEN' ? (
            <div className="cond-between">
              <ValueInput id={`${id}-v1`} label="From" field={field} value={condition.value ?? ''} invalid={!!error}
                onChange={(v) => onChange({ ...condition, value: v })} />
              <span aria-hidden>and</span>
              <ValueInput id={`${id}-v2`} label="To" field={field} value={condition.value2 ?? ''} invalid={!!error}
                onChange={(v) => onChange({ ...condition, value2: v })} />
            </div>
          ) : (
            <ValueInput id={`${id}-v1`} label="Value" field={field} value={condition.value ?? ''} invalid={!!error}
              onChange={(v) => onChange({ ...condition, value: v })} />
          )}
        </div>

        <button type="button" className="btn btn-ghost btn-icon btn-sm cond-remove" onClick={onRemove}
          aria-label={`Remove condition ${index + 1}`} title="Remove condition">
          <X size={16} />
        </button>
      </div>
      {error && <div className="cond-error" role="alert"><AlertCircle size={13} aria-hidden /> {error}</div>}
    </div>
  )
}

function ValueInput({ id, label, field, value, invalid, onChange }: {
  id: string; label: string; field?: FilterField; value: string; invalid: boolean; onChange: (v: string) => void
}) {
  const common = { id, 'aria-invalid': invalid && !value.trim() }
  const srLabel = <label className="sr-only" htmlFor={id}>{label}</label>

  if (field?.type === 'ENUM') {
    return (
      <>{srLabel}
        <select {...common} className="select" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">Select…</option>
          {field.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </>
    )
  }
  if (field?.type === 'DATE') {
    return <>{srLabel}<input {...common} className="input" type="date" value={value} onChange={(e) => onChange(e.target.value)} /></>
  }
  if (field?.type === 'NUMBER') {
    return (
      <>{srLabel}
        <div className="input-affix">
          <span className="affix" aria-hidden>₹</span>
          <input {...common} className="input num" inputMode="decimal" placeholder="0"
            value={formatInr(value)} onChange={(e) => onChange(parseInr(e.target.value))} />
        </div>
      </>
    )
  }
  return <>{srLabel}<input {...common} className="input" placeholder="Enter text" value={value} maxLength={200} onChange={(e) => onChange(e.target.value)} /></>
}

/** Keeps the stored value as a plain number string ("250000") but shows Indian grouping ("2,50,000"). */
function formatInr(raw: string) {
  if (!raw) return ''
  const [int, dec] = raw.split('.')
  const grouped = int ? Number(int).toLocaleString('en-IN') : '0'
  return dec !== undefined ? `${grouped}.${dec}` : grouped
}

function parseInr(display: string) {
  const cleaned = display.replace(/[^0-9.]/g, '')
  const [int, ...rest] = cleaned.split('.')
  return rest.length ? `${int}.${rest.join('').slice(0, 2)}` : int
}
