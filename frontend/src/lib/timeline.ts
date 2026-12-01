import type { Activity, FieldChange, LeadStage } from '../api/types'
import { STAGE_LABEL } from './format'

/*
 * Turns backend activity rows into display-ready timeline events.
 *
 * The API returns a typed event (`type`) plus a human-readable `message` written by the services in
 * a fixed format (e.g. "Moved from New to Contacted · Reason: …"). The title always comes from the
 * type; details are extracted from the message when it matches a known format, and otherwise the
 * raw message is shown unchanged. Nothing is invented: every event here is a real history row.
 */

export type EventKind =
  | 'created' | 'stage' | 'won' | 'lost' | 'edit' | 'owner'
  | 'fu-created' | 'fu-completed' | 'fu-reopened' | 'fu-updated' | 'fu-deleted' | 'project'
  | 'wa-out' | 'wa-in'

export interface TimelineEvent {
  id: number
  kind: EventKind
  title: string
  /** Main sentence under the title. */
  detail?: string
  /** A before → after change, shown as two values with an arrow. */
  change?: { label?: string; from: string; to: string }
  /** Several field edits, each with its own before → after (null = empty). */
  changes?: FieldChange[]
  /** Extra facts (reason, amount, due date…). */
  notes: string[]
  actor: string
  at: string
}

const quoted = (s: string) => `“${s}”`
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function toTimelineEvent(a: Activity): TimelineEvent {
  const base = { id: a.id, actor: a.actorName, at: a.createdAt, notes: [] as string[] }
  const m = a.message
  let match: RegExpMatchArray | null

  switch (a.type) {
    case 'LEAD_CREATED':
      match = m.match(/^Created lead from (.+), owned by (.+)$/)
      return match
        ? { ...base, kind: 'created', title: 'Lead created', detail: `Added from ${match[1]}`, notes: [`Owner: ${match[2]}`] }
        : { ...base, kind: 'created', title: 'Lead created', detail: m }

    case 'STAGE_CHANGED': {
      match = m.match(/^Moved from (.+?) to (.+?)(?: · (.*))?$/)
      if (!match) return { ...base, kind: 'stage', title: 'Stage changed', detail: m }
      const [, from, to, extra] = match
      const change = { from, to }
      if (to === 'Won') return { ...base, kind: 'won', title: 'Deal won', change, notes: extra ? [`Closed at ${extra}`] : [] }
      if (to === 'Lost') return { ...base, kind: 'lost', title: 'Lead marked Lost', change, notes: extra ? [extra] : [] }
      return { ...base, kind: 'stage', title: 'Stage changed', change }
    }

    case 'LEAD_UPDATED': {
      // Newer edits carry exact before/after values per field.
      if (a.changes?.length) {
        return { ...base, kind: 'edit', title: 'Lead edited', changes: a.changes }
      }
      // Older history only recorded which fields changed (plus the deal value), so parse the message.
      const parts = m.replace(/^Updated /, '').split(', ') // Indian grouping has no ", " inside amounts
      const value = parts.map((p) => p.match(/^expected value (.+) → (.+)$/)).find(Boolean)
      const others = parts.filter((p) => !p.startsWith('expected value '))
      return {
        ...base, kind: 'edit', title: 'Lead edited',
        change: value ? { label: 'Deal value', from: value[1], to: value[2] } : undefined,
        detail: others.length ? `${cap(joinWords(others))} ${others.length === 1 ? 'was' : 'were'} updated` : undefined,
      }
    }

    case 'OWNER_CHANGED':
      match = m.match(/^Reassigned from (.+?) to (.+?)(?: · (.*))?$/)
      return match
        ? { ...base, kind: 'owner', title: 'Owner changed', change: { from: match[1], to: match[2] }, notes: match[3] ? [cap(match[3])] : [] }
        : { ...base, kind: 'owner', title: 'Owner changed', detail: m }

    case 'FOLLOW_UP_CREATED':
      match = m.match(/^Scheduled follow-up "(.+)" for (.+?) · (.+)$/)
      return match
        ? { ...base, kind: 'fu-created', title: 'Follow-up scheduled', detail: quoted(match[1]), notes: [`Due ${match[2]}`, `Assigned to ${match[3]}`] }
        : { ...base, kind: 'fu-created', title: 'Follow-up scheduled', detail: m }

    case 'FOLLOW_UP_COMPLETED':
      match = m.match(/^Completed follow-up "(.+)"$/)
      return { ...base, kind: 'fu-completed', title: 'Follow-up completed', detail: match ? quoted(match[1]) : m }

    case 'FOLLOW_UP_REOPENED':
      match = m.match(/^Reopened follow-up "(.+)"$/)
      return { ...base, kind: 'fu-reopened', title: 'Follow-up reopened', detail: match ? quoted(match[1]) : m }

    case 'FOLLOW_UP_UPDATED':
      match = m.match(/^Updated follow-up "(.+)"$/)
      return {
        ...base, kind: 'fu-updated', title: 'Follow-up updated',
        detail: match ? quoted(match[1]) : m,
        changes: a.changes?.length ? a.changes : undefined,
      }

    case 'FOLLOW_UP_DELETED':
      match = m.match(/^Removed follow-up "(.+)"$/)
      return { ...base, kind: 'fu-deleted', title: 'Follow-up removed', detail: match ? quoted(match[1]) : m }

    case 'PROJECT_CREATED':
      match = m.match(/^Created project "(.+)" with starter checklist: (.+)$/)
      return match
        ? { ...base, kind: 'project', title: 'Project created', detail: quoted(match[1]), notes: [`Checklist: ${match[2]}`] }
        : { ...base, kind: 'project', title: 'Project created', detail: m }

    // External communication with the lead (not internal team chat).
    case 'WHATSAPP_SENT':
    case 'WHATSAPP_RECEIVED': {
      const sent = a.type === 'WHATSAPP_SENT'
      match = m.match(/^WhatsApp (?:sent|received)(?: \[(.+?)\])?: "([\s\S]*)"$/)
      const event: TimelineEvent = {
        ...base,
        kind: sent ? 'wa-out' : 'wa-in',
        title: sent ? 'WhatsApp sent' : 'WhatsApp received',
        detail: match ? quoted(match[2]) : m,
        // Inbound messages have no LeadFlow actor: they come from the lead.
        actor: sent ? base.actor : 'From the lead',
      }
      if (match?.[1]) event.notes = [cap(match[1])]
      return event
    }
  }
}

function joinWords(items: string[]) {
  return items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** Groups events (already newest-first from the API) under day headings. */
export function groupByDay(events: TimelineEvent[]) {
  const groups: { label: string; events: TimelineEvent[] }[] = []
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  for (const e of events) {
    const d = new Date(e.at)
    const label = sameDay(d, today) ? 'Today'
      : sameDay(d, yesterday) ? 'Yesterday'
      : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    const last = groups[groups.length - 1]
    if (last?.label === label) last.events.push(e)
    else groups.push({ label, events: [e] })
  }
  return groups
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** The open stage a lost lead was lost from, read from its own history (null if unknown). */
export function lostFromStage(activities: Activity[] | null): LeadStage | null {
  if (!activities) return null
  for (const a of activities) {
    const m = a.type === 'STAGE_CHANGED' ? a.message.match(/^Moved from (.+?) to Lost/) : null
    if (m) {
      const entry = (Object.entries(STAGE_LABEL) as [LeadStage, string][]).find(([, label]) => label === m[1])
      return entry?.[0] ?? null
    }
  }
  return null
}
