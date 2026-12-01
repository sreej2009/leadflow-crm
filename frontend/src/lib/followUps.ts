import type { FollowUp } from '../api/types'

/**
 * Maps leadId -> that lead's next open follow-up.
 * Expects the list from GET /follow-ups (open only, already sorted by due date),
 * so the first entry per lead is the soonest. Avoids an extra request per row.
 */
export function nextFollowUpByLead(openFollowUps: FollowUp[]) {
  const map = new Map<number, FollowUp>()
  for (const f of openFollowUps) {
    if (!map.has(f.leadId)) map.set(f.leadId, f)
  }
  return map
}
