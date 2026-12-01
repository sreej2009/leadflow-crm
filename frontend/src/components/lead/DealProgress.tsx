import { AlertCircle, ArrowRight, Check, Pencil, Trophy, X, XCircle } from 'lucide-react'
import type { Lead, LeadStage } from '../../api/types'
import { STAGE_LABEL, money, shortDate } from '../../lib/format'

const OPEN_STEPS: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL_SENT']

type StepState = 'completed' | 'current' | 'upcoming' | 'skipped' | 'won' | 'lost'

const STATE_TEXT: Record<StepState, string> = {
  completed: 'Completed', current: 'Current stage', upcoming: 'Upcoming', skipped: 'Skipped', won: 'Won', lost: 'Lost',
}

/** What to do next, per target stage. Purely descriptive; the backend decides what is allowed. */
const NEXT_HINT: Partial<Record<LeadStage, string>> = {
  CONTACTED: 'Reach out and log the first conversation with this lead.',
  QUALIFIED: 'Confirm budget, need and who makes the decision.',
  PROPOSAL_SENT: 'Send a proposal with scope and pricing.',
  WON: 'The proposal is out. Close the deal when it’s signed.',
}

/**
 * Stage stepper + "Next step" panel. Which actions appear comes entirely from
 * `lead.allowedNextStages` (computed by the backend workflow), so the UI never re-implements rules.
 */
export function DealProgress({ lead, lostFrom, movingTo, onMove, onEditValue }: {
  lead: Lead
  /** For lost leads: the stage it was lost from (from history), to show how far it got. */
  lostFrom: LeadStage | null
  movingTo: LeadStage | null
  onMove: (s: LeadStage) => void
  onEditValue: () => void
}) {
  const steps = stepStates(lead.stage, lostFrom)

  return (
    <div className="deal-progress">
      <ol className="stepper2" aria-label="Pipeline progress">
        {steps.map((s, i) => (
          <li key={s.key} className={`step2 is-${s.state}${i > 0 && steps[i - 1].reached && s.reached ? ' link-on' : ''}`}
            aria-current={s.state === 'current' || s.state === 'won' || s.state === 'lost' ? 'step' : undefined}>
            <span className="step2-marker" aria-hidden>
              {s.state === 'completed' ? <Check size={14} strokeWidth={3} />
                : s.state === 'won' ? <Trophy size={14} />
                : s.state === 'lost' ? <X size={14} strokeWidth={3} />
                : i + 1}
            </span>
            <span className="step2-text">
              <span className="step2-label">{s.label}</span>
              <span className="step2-state">{STATE_TEXT[s.state]}</span>
            </span>
          </li>
        ))}
      </ol>

      <NextStep lead={lead} movingTo={movingTo} onMove={onMove} onEditValue={onEditValue} />
    </div>
  )
}

function stepStates(stage: LeadStage, lostFrom: LeadStage | null) {
  const currentIdx = OPEN_STEPS.indexOf(stage)
  const lostIdx = lostFrom ? OPEN_STEPS.indexOf(lostFrom) : -1
  const open = OPEN_STEPS.map((s, i) => {
    let state: StepState
    if (stage === 'WON') state = 'completed'
    else if (stage === 'LOST') state = i <= lostIdx ? 'completed' : 'skipped'
    else state = i < currentIdx ? 'completed' : i === currentIdx ? 'current' : 'upcoming'
    return { key: s, label: STAGE_LABEL[s], state, reached: state === 'completed' || state === 'current' }
  })
  const finalState: StepState = stage === 'WON' ? 'won' : stage === 'LOST' ? 'lost' : 'upcoming'
  const final = {
    key: 'CLOSED', label: stage === 'WON' ? 'Won' : stage === 'LOST' ? 'Lost' : 'Won / Lost',
    state: finalState, reached: finalState === 'won',
  }
  return [...open, final]
}

function NextStep({ lead, movingTo, onMove, onEditValue }: {
  lead: Lead; movingTo: LeadStage | null; onMove: (s: LeadStage) => void; onEditValue: () => void
}) {
  if (lead.stage === 'WON') {
    return (
      <div className="next-step outcome won" role="status">
        <span className="next-icon" aria-hidden><Trophy size={18} /></span>
        <div className="next-text">
          <span className="next-eyebrow">Outcome</span>
          <strong>Deal won · {money(lead.expectedValue)}</strong>
          <span>{lead.closedAt ? `Closed on ${shortDate(lead.closedAt)}. ` : ''}Won is a final stage.</span>
        </div>
      </div>
    )
  }
  if (lead.stage === 'LOST') {
    return (
      <div className="next-step outcome lost" role="status">
        <span className="next-icon" aria-hidden><XCircle size={18} /></span>
        <div className="next-text">
          <span className="next-eyebrow">Outcome</span>
          <strong>Lead lost{lead.closedAt ? ` · ${shortDate(lead.closedAt)}` : ''}</strong>
          <span>Reason: {lead.lostReason}</span>
        </div>
      </div>
    )
  }

  // Only transitions the backend allows from this stage.
  const primary = lead.allowedNextStages.find((s) => s !== 'LOST')
  const canLose = lead.allowedNextStages.includes('LOST')
  const wonBlocked = primary === 'WON' && lead.expectedValue <= 0
  const busy = movingTo !== null

  return (
    <div className="next-step">
      <div className="next-text">
        <span className="next-eyebrow">Next step</span>
        <strong>{primary ? STAGE_LABEL[primary] : 'No further stages'}</strong>
        {wonBlocked ? (
          <span className="next-warn">
            <AlertCircle size={14} aria-hidden /> Set a deal value above ₹0 before marking this as Won.
          </span>
        ) : (
          <span>{primary ? NEXT_HINT[primary] : ''}</span>
        )}
      </div>
      <div className="next-actions">
        {canLose && (
          <button className="btn btn-danger-ghost" onClick={() => onMove('LOST')} disabled={busy}>
            <XCircle size={15} /> Mark as Lost
          </button>
        )}
        {wonBlocked && (
          <button className="btn" onClick={onEditValue}><Pencil size={14} /> Set deal value</button>
        )}
        {primary === 'WON' ? (
          <button className="btn btn-success" onClick={() => onMove('WON')} disabled={busy || wonBlocked}>
            <Trophy size={15} /> Mark as Won
          </button>
        ) : primary ? (
          <button className="btn btn-primary" onClick={() => onMove(primary)} disabled={busy}>
            {movingTo === primary && <span className="spinner" aria-hidden />}
            Move to {STAGE_LABEL[primary]} <ArrowRight size={15} />
          </button>
        ) : null}
      </div>
    </div>
  )
}
