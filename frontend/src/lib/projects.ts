import type { Project } from '../api/types'

/** Delivery phase shown in the UI. The API only stores ACTIVE/COMPLETED; "not started" = nothing ticked yet. */
export type ProjectPhase = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED'

export function projectPhase(p: Project): ProjectPhase {
  if (p.status === 'COMPLETED') return 'COMPLETED'
  return p.doneCount === 0 ? 'NOT_STARTED' : 'IN_PROGRESS'
}

export const PHASE_LABEL: Record<ProjectPhase, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
}

/** "Acme — Onboarding" → "Onboarding" (falls back to the full name). */
export function projectKind(p: Project) {
  const i = p.name.lastIndexOf(' — ')
  return i >= 0 ? p.name.slice(i + 3) : p.name
}
