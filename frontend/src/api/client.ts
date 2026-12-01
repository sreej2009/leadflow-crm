import type {
  Activity, AiResponse, ChatConversation, ChatMessage, Dashboard, FilterCondition, FilterField, FollowUp, FollowUpStatus, ImportResult,
  Lead, LeadInput, LeadSource, LeadStage, MatchMode, Page, PipelineColumn, Project, SavedView, ShareTarget, User,
  WhatsAppConversation, WhatsAppMessage,
} from './types'

export type AiTaskSlug =
  | 'next-step' | 'follow-up-email' | 'whatsapp-message'
  | 'whatsapp-shorter' | 'whatsapp-professional' | 'whatsapp-proposal' | 'whatsapp-overdue'

const TOKEN_KEY = 'leadflow.token'

/** Error thrown for any non-2xx response, carrying the backend's message and per-field errors. */
export class ApiError extends Error {
  status: number
  fieldErrors: Record<string, string>

  constructor(status: number, message: string, fieldErrors: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

export const tokenStore = {
  get: () => {
    try { return localStorage.getItem(TOKEN_KEY) } catch { return null }
  },
  set: (token: string) => {
    try { localStorage.setItem(TOKEN_KEY, token) } catch { /* storage unavailable */ }
  },
  clear: () => {
    try { localStorage.removeItem(TOKEN_KEY) } catch { /* storage unavailable */ }
  },
}

let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

/** Sends a request with the session token; JSON bodies are serialised, FormData is sent as multipart. */
async function send(method: string, path: string, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  const isForm = body instanceof FormData
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json'

  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method, headers, body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.')
  }
  if (res.status === 401 && path !== '/auth/login') onUnauthorized()
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new ApiError(res.status, data?.message ?? `Request failed (${res.status})`, data?.fieldErrors ?? {})
  }
  return res
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, body)
  if (res.status === 204) return undefined as T
  return (await res.json().catch(() => null)) as T
}

/** Downloads a server-generated file (e.g. CSV export) and saves it with the server's filename. */
async function download(method: string, path: string, body?: unknown): Promise<{ filename: string; count: number | null }> {
  const res = await send(method, path, body)
  const disposition = res.headers.get('Content-Disposition') ?? ''
  const filename = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? 'download.csv'
  const countHeader = res.headers.get('X-Export-Count')
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return { filename, count: countHeader === null ? null : Number(countHeader) }
}

function qs(params: Record<string, string | number | undefined | null>) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') search.set(k, String(v))
  })
  const s = search.toString()
  return s ? `?${s}` : ''
}

export interface LeadQuery {
  q?: string
  stage?: LeadStage | ''
  ownerId?: number | string
  source?: LeadSource | ''
  page?: number
  size?: number
  sort?: string
  dir?: 'asc' | 'desc'
}

export const api = {
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('POST', '/auth/login', { email, password }),
  me: () => request<User>('GET', '/auth/me'),
  users: () => request<User[]>('GET', '/users'),

  leads: (query: LeadQuery) => request<Page<Lead>>('GET', `/leads${qs({ ...query })}`),
  /** Server-side search with quick + advanced filters; paging and sorting stay in the database. */
  searchLeads: (body: {
    q?: string; stage?: string; ownerId?: number; source?: string
    match: MatchMode; conditions: FilterCondition[]
    page: number; size: number; sort: string; dir: 'asc' | 'desc'
  }) => request<Page<Lead>>('POST', '/leads/search', body),
  filterFields: () => request<FilterField[]>('GET', '/leads/filter-fields'),
  /** Same body as searchLeads (paging ignored); the server applies permissions and filters. */
  exportLeads: (body: { q?: string; stage?: string; ownerId?: number; source?: string; match: MatchMode; conditions: FilterCondition[]; sort: string; dir: 'asc' | 'desc' }) =>
    download('POST', '/leads/export', body),
  importLeads: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<ImportResult>('POST', '/leads/import', form)
  },
  ai: (leadId: number, task: AiTaskSlug, draft?: string) =>
    request<AiResponse>('POST', `/leads/${leadId}/ai/${task}`, draft ? { draft } : undefined),
  leadProject: (leadId: number) => request<Project>('GET', `/leads/${leadId}/project`),
  projects: () => request<Project[]>('GET', '/projects'),
  setProjectTask: (projectId: number, taskId: number, done: boolean) =>
    request<Project>('PATCH', `/projects/${projectId}/tasks/${taskId}`, { done }),

  // Internal team chat — the sender is always the signed-in user (server-side).
  chatConversations: () => request<ChatConversation[]>('GET', '/chat/conversations'),
  chatThread: (userId: number) => request<ChatMessage[]>('GET', `/chat/conversations/${userId}/messages`),
  chatSend: (userId: number, body: string) => request<ChatMessage>('POST', `/chat/conversations/${userId}/messages`, { body }),
  chatMarkRead: (userId: number) => request<void>('POST', `/chat/conversations/${userId}/read`),
  chatUnread: () => request<{ count: number }>('GET', '/chat/unread'),
  chatShareTargets: (ref: { leadId?: number; projectId?: number }) => request<ShareTarget[]>('GET', `/chat/share-targets${qs(ref)}`),
  chatShare: (body: { recipientId: number; leadId?: number; projectId?: number; note?: string }) =>
    request<ChatMessage>('POST', '/chat/share', body),

  // WhatsApp with a lead — the recipient number always comes from the lead record (server-side).
  whatsApp: (leadId: number) => request<WhatsAppConversation>('GET', `/leads/${leadId}/whatsapp`),
  whatsAppSend: (leadId: number, body: string) => request<WhatsAppMessage>('POST', `/leads/${leadId}/whatsapp/messages`, { body }),
  whatsAppSimulateReply: (leadId: number, body: string) =>
    request<WhatsAppMessage>('POST', `/leads/${leadId}/whatsapp/simulate-reply`, { body }),

  savedViews: () => request<SavedView[]>('GET', '/saved-views'),
  createSavedView: (body: { name: string; isDefault: boolean; definition: SavedView['definition'] }) =>
    request<SavedView>('POST', '/saved-views', body),
  updateSavedView: (id: number, body: { name?: string; isDefault?: boolean }) =>
    request<SavedView>('PATCH', `/saved-views/${id}`, body),
  deleteSavedView: (id: number) => request<void>('DELETE', `/saved-views/${id}`),
  lead: (id: number) => request<Lead>('GET', `/leads/${id}`),
  createLead: (input: LeadInput) => request<Lead>('POST', '/leads', input),
  updateLead: (id: number, input: LeadInput) => request<Lead>('PUT', `/leads/${id}`, input),
  deleteLead: (id: number) => request<void>('DELETE', `/leads/${id}`),
  changeStage: (id: number, stage: LeadStage, lostReason?: string) =>
    request<Lead>('PATCH', `/leads/${id}/stage`, { stage, lostReason }),
  reassign: (id: number, ownerId: number) => request<Lead>('PATCH', `/leads/${id}/owner`, { ownerId }),
  activities: (id: number) => request<Activity[]>('GET', `/leads/${id}/activities`),

  leadFollowUps: (id: number) => request<FollowUp[]>('GET', `/leads/${id}/follow-ups`),
  createFollowUp: (leadId: number, input: { title: string; dueDate: string; assigneeId?: number }) =>
    request<FollowUp>('POST', `/leads/${leadId}/follow-ups`, input),
  followUps: (status?: FollowUpStatus) => request<FollowUp[]>('GET', `/follow-ups${qs({ status })}`),
  setFollowUpCompleted: (id: number, completed: boolean) =>
    request<FollowUp>('PATCH', `/follow-ups/${id}`, { completed }),
  /** Partial update: only the fields sent change (title / dueDate / assigneeId / completed). */
  updateFollowUp: (id: number, changes: { title?: string; dueDate?: string; assigneeId?: number; completed?: boolean }) =>
    request<FollowUp>('PATCH', `/follow-ups/${id}`, changes),
  deleteFollowUp: (id: number) => request<void>('DELETE', `/follow-ups/${id}`),

  dashboard: () => request<Dashboard>('GET', '/dashboard'),
  pipeline: (ownerId?: number | string) => request<PipelineColumn[]>('GET', `/pipeline${qs({ ownerId })}`),
}
