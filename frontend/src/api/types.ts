export type Role = 'ADMIN' | 'SALES_REP'
export type LeadStage = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'PROPOSAL_SENT' | 'WON' | 'LOST'
export type LeadSource = 'WEBSITE' | 'REFERRAL' | 'COLD_CALL' | 'OTHER'
export type FollowUpStatus = 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING' | 'COMPLETED'
export type ActivityType =
  | 'LEAD_CREATED'
  | 'LEAD_UPDATED'
  | 'STAGE_CHANGED'
  | 'OWNER_CHANGED'
  | 'FOLLOW_UP_CREATED'
  | 'FOLLOW_UP_COMPLETED'
  | 'FOLLOW_UP_REOPENED'
  | 'FOLLOW_UP_UPDATED'
  | 'FOLLOW_UP_DELETED'
  | 'PROJECT_CREATED'
  | 'WHATSAPP_SENT'
  | 'WHATSAPP_RECEIVED'

export interface User {
  id: number
  name: string
  email: string
  role: Role
}

export interface Lead {
  id: number
  name: string
  company: string
  email: string
  phone: string | null
  source: LeadSource
  expectedValue: number
  stage: LeadStage
  owner: User
  lostReason: string | null
  createdAt: string
  updatedAt: string
  closedAt: string | null
  allowedNextStages: LeadStage[]
}

export interface LeadInput {
  name: string
  company: string
  email: string
  phone: string
  source: LeadSource
  expectedValue: number
  ownerId?: number
}

export interface Page<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface FollowUp {
  id: number
  leadId: number
  leadName: string
  leadCompany: string
  leadPhone: string | null
  title: string
  dueDate: string
  assignee: User
  completed: boolean
  completedAt: string | null
  status: FollowUpStatus
}

export interface Activity {
  id: number
  leadId: number
  leadName: string
  type: ActivityType
  message: string
  actorName: string
  createdAt: string
  /** Field-level before/after values for lead edits (empty for other events and older history). */
  changes?: FieldChange[]
}

export interface FieldChange {
  field: string
  label: string
  /** null = the field was empty */
  from: string | null
  to: string | null
}

export interface StageSummary {
  stage: LeadStage
  count: number
  totalValue: number
}

export interface Dashboard {
  totalLeads: number
  openLeads: number
  openPipelineValue: number
  wonValueThisMonth: number
  wonCountThisMonth: number
  overdueFollowUps: number
  dueTodayFollowUps: number
  stages: StageSummary[]
  recentActivity: Activity[]
  upcomingFollowUps: FollowUp[]
}

export interface PipelineColumn {
  stage: LeadStage
  count: number
  totalValue: number
  leads: Lead[]
}

// ---------------------------------------------------------------- advanced filters & saved views

export type MatchMode = 'ALL' | 'ANY'
export type FilterFieldType = 'TEXT' | 'ENUM' | 'NUMBER' | 'DATE'
export type FilterOperator =
  | 'CONTAINS' | 'NOT_CONTAINS' | 'EQUALS' | 'NOT_EQUALS' | 'STARTS_WITH' | 'ENDS_WITH'
  | 'IS' | 'IS_NOT' | 'GT' | 'GTE' | 'LT' | 'LTE' | 'BETWEEN' | 'BEFORE' | 'AFTER' | 'IS_EMPTY' | 'IS_NOT_EMPTY'

export interface Option { value: string; label: string }

/** Served by GET /leads/filter-fields: the backend decides valid operators and values per field. */
export interface FilterField {
  field: string
  label: string
  type: FilterFieldType
  operators: { value: FilterOperator; label: string }[]
  options: Option[]
}

export interface FilterCondition {
  field: string
  operator: FilterOperator
  value?: string
  value2?: string
}

/** Everything that shapes the lead list (except paging/sorting). Also what a saved view stores. */
export interface LeadFilterState {
  q?: string
  stage?: LeadStage | ''
  ownerId?: string
  source?: LeadSource | ''
  match: MatchMode
  conditions: FilterCondition[]
}

export interface SavedView {
  id: number
  name: string
  isDefault: boolean
  definition: {
    match?: MatchMode | null
    conditions?: FilterCondition[] | null
    stage?: LeadStage | null
    ownerId?: number | null
    source?: LeadSource | null
    q?: string | null
  }
  createdAt: string
}

// ---------------------------------------------------------------- Part C: AI, projects, import

/** mode DEMO = built-in deterministic assistant (no AI provider configured); LIVE = real model. */
export interface AiResponse {
  task: 'NEXT_STEP' | 'FOLLOW_UP_EMAIL' | 'WHATSAPP_MESSAGE' | 'WHATSAPP_SHORTER' | 'WHATSAPP_PROFESSIONAL' | 'WHATSAPP_PROPOSAL' | 'WHATSAPP_OVERDUE'
  mode: 'DEMO' | 'LIVE'
  provider: string
  title: string
  subject: string | null
  content: string
  generatedAt: string
}

export interface ProjectTask {
  id: number
  title: string
  position: number
  done: boolean
  completedAt: string | null
}

export interface Project {
  id: number
  name: string
  company: string
  status: 'ACTIVE' | 'COMPLETED'
  owner: User
  leadId: number
  leadName: string
  dealValue: number
  createdAt: string
  doneCount: number
  tasks: ProjectTask[]
}

export interface ImportResult {
  totalRows: number
  imported: number
  failed: number
  errors: { row: number; message: string }[]
  importedLeadIds: number[]
}

// ---------------------------------------------------------------- Internal team chat (user ↔ user)

/** Snapshot of a shared lead/project, taken when it was shared. */
export interface ChatCard {
  type: 'LEAD' | 'PROJECT'
  refId: number
  leadId: number
  title: string
  company: string
  status: string
  value: number | null
  ownerName: string
  done: number | null
  total: number | null
}

export interface ChatMessage {
  id: number
  senderId: number
  recipientId: number
  mine: boolean
  kind: 'TEXT' | 'LEAD' | 'PROJECT'
  body: string | null
  card: ChatCard | null
  createdAt: string
  readAt: string | null
}

export interface ChatConversation {
  user: User
  lastMessage: ChatMessage | null
  unread: number
  active: boolean
}

export interface ShareTarget {
  user: User
  canView: boolean
}

// ---------------------------------------------------------------- WhatsApp (user ↔ external lead)

export interface WhatsAppMessage {
  id: number
  direction: 'OUTBOUND' | 'INBOUND'
  body: string
  status: 'DEMO' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'RECEIVED'
  provider: string
  error: string | null
  sentBy: User | null
  createdAt: string
}

export interface WhatsAppConversation {
  leadId: number
  leadName: string
  company: string
  ownerName: string
  expectedValue: number
  phone: string | null
  phoneValid: boolean
  mode: 'DEMO' | 'LIVE'
  provider: string
  clickToChatUrl: string | null
  messages: WhatsAppMessage[]
}
