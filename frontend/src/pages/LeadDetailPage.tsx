import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft, ArrowRight, Building2, CalendarDays, Check, Clock3, Copy, Mail, MessageCircle, MoreHorizontal, Pencil,
  Phone, Share2, Tag, UserRound, XCircle,
} from 'lucide-react'
import { api } from '../api/client'
import type { ApiError } from '../api/client'
import type { Lead, LeadStage } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../lib/useApi'
import { SOURCE_LABEL, STAGE_LABEL, dateTime, dueLabel, money } from '../lib/format'
import { lostFromStage } from '../lib/timeline'
import { Card } from '../components/Card'
import { LeadFormModal } from '../components/LeadFormModal'
import { ConfirmDialog } from '../components/Modal'
import { StageChangeDialog } from '../components/StageChangeDialog'
import { useToast } from '../components/Toast'
import { EmptyState, ErrorState, FollowUpBadge, Person, Skeleton, StageBadge } from '../components/ui'
import { DealProgress } from '../components/lead/DealProgress'
import { AiAssistantCard } from '../components/lead/AiAssistantCard'
import { ProjectCard } from '../components/lead/ProjectCard'
import { hasWhatsAppNumber } from '../lib/whatsapp'
import { WhatsAppDrawer } from '../components/whatsapp/WhatsAppDrawer'
import { ShareInChatModal } from '../components/chat/ShareInChatModal'
import { LeadFollowUps } from '../components/lead/LeadFollowUps'
import { LeadActionsDrawer } from '../components/lead/LeadActionsDrawer'
import { FollowUpModal } from '../components/lead/FollowUpModal'
import { ReassignModal } from '../components/lead/ReassignModal'
import { LeadTimeline } from '../components/lead/LeadTimeline'

type DetailTab = 'overview' | 'follow-ups' | 'timeline'

export function LeadDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const toast = useToast()
  const { isAdmin } = useAuth()

  const leadReq = useApi(() => api.lead(id), [id])
  const activityReq = useApi(() => api.activities(id), [id])
  const followUpReq = useApi(() => api.leadFollowUps(id), [id])
  const lead = leadReq.data

  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [reassignOpen, setReassignOpen] = useState(false)
  const [terminalTarget, setTerminalTarget] = useState<LeadStage | null>(null)
  const [movingTo, setMovingTo] = useState<LeadStage | null>(null)
  const [tab, setTab] = useState<DetailTab>('overview')
  const [actionsOpen, setActionsOpen] = useState(false)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const moreBtnRef = useRef<HTMLButtonElement>(null)
  const [waOpen, setWaOpen] = useState(false)
  const [waText, setWaText] = useState<string | undefined>(undefined)
  const [shareOpen, setShareOpen] = useState(false)
  const openWhatsApp = (text?: string) => { setWaText(text); setWaOpen(true) }

  // The native dialog returns focus to the "…" button on close; this is a fallback in case focus
  // was lost (e.g. when an action closed a stacked modal and the drawer together).
  useEffect(() => {
    if (actionsOpen) return
    const id = requestAnimationFrame(() => {
      if (document.activeElement === document.body) moreBtnRef.current?.focus()
    })
    return () => cancelAnimationFrame(id)
  }, [actionsOpen])

  function applyLead(updated: Lead) {
    leadReq.setData(updated)
    activityReq.reload()
  }

  // Won/Lost need confirmation (and a reason for Lost); other moves go straight to the backend,
  // which validates the transition again.
  async function moveTo(stage: LeadStage) {
    if (!lead) return
    if (stage === 'WON' || stage === 'LOST') {
      setTerminalTarget(stage)
      return
    }
    setMovingTo(stage)
    try {
      applyLead(await api.changeStage(lead.id, stage))
      toast.success(`Moved to ${STAGE_LABEL[stage]}`)
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setMovingTo(null)
    }
  }

  async function confirmDelete() {
    if (!lead) return
    setDeleteBusy(true)
    try {
      await api.deleteLead(lead.id)
      toast.success(`${lead.name} deleted`)
      navigate('/leads', { replace: true })
    } catch (e) {
      toast.error((e as ApiError).message)
      setDeleteBusy(false)
    }
  }

  if (leadReq.error) {
    const notFound = (leadReq.error as ApiError).status === 404
    return (
      <div className="card">
        {notFound ? (
          <EmptyState title="Lead not found" action={<Link to="/leads" className="btn">Back to leads</Link>}>
            This lead doesn’t exist or isn’t assigned to you.
          </EmptyState>
        ) : (
          <ErrorState error={leadReq.error} onRetry={leadReq.reload} />
        )}
      </div>
    )
  }

  const openFollowUps = followUpReq.data?.filter((f) => !f.completed) ?? []
  const tabs: { id: DetailTab; label: string; count?: number }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'follow-ups', label: 'Follow-ups', count: followUpReq.data ? openFollowUps.length : undefined },
    { id: 'timeline', label: 'Timeline', count: activityReq.data?.length },
  ]

  // Arrow keys move between tabs, per the WAI-ARIA tabs pattern.
  function onTabKey(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = tabs.findIndex((t) => t.id === tab)
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
    setTab(next.id)
    document.getElementById(`tab-${next.id}`)?.focus()
  }

  const tel = lead?.phone ? `tel:${lead.phone.replace(/[^+\d]/g, '')}` : undefined

  return (
    <>
      <Link to="/leads" className="back-link"><ArrowLeft size={15} /> Back to Leads</Link>

      {!lead ? <HeroSkeleton /> : (
        <section className="card lead-hero" aria-label="Lead summary">
          <div className="lead-header">
            <div className="lead-header-main">
              <span className="company-mark" aria-hidden><Building2 size={24} /></span>
              <div style={{ minWidth: 0 }}>
                <div className="lead-title-row">
                  <h1 className="lead-title">{lead.company}</h1>
                  <StageBadge stage={lead.stage} large />
                </div>
                <div className="lead-contact">
                  <span><UserRound size={14} aria-hidden /><strong style={{ color: 'var(--text)', fontWeight: 600 }}>{lead.name}</strong></span>
                  <a href={`mailto:${lead.email}`}><Mail size={14} aria-hidden />{lead.email}</a>
                  {lead.phone
                    ? <a href={tel}><Phone size={14} aria-hidden />{lead.phone}</a>
                    : <span className="muted"><Phone size={14} aria-hidden />No phone</span>}
                </div>
              </div>
            </div>

            {/* Primary actions; Delete lives in the overflow menu. On phones Edit/Reassign move there too. */}
            <div className="action-group" role="group" aria-label="Lead actions">
              {tel ? (
                <a className="btn action-btn" href={tel} aria-label={`Call ${lead.name}`}>
                  <Phone size={15} aria-hidden /><span className="action-label">Call</span>
                </a>
              ) : (
                <button className="btn action-btn" disabled title="No phone number on file" aria-label="Call (no phone number on file)">
                  <Phone size={15} aria-hidden /><span className="action-label">Call</span>
                </button>
              )}
              <a className="btn action-btn" href={`mailto:${lead.email}`} aria-label={`Email ${lead.name}`}>
                <Mail size={15} aria-hidden /><span className="action-label">Email</span>
              </a>
              <button className="btn action-btn btn-wa-action" onClick={() => openWhatsApp()} aria-label={`WhatsApp ${lead.name}`}
                title={hasWhatsAppNumber(lead.phone) ? 'WhatsApp conversation with this lead' : 'Phone number required for WhatsApp'}>
                <MessageCircle size={15} aria-hidden /><span className="action-label">WhatsApp</span>
              </button>
              <span className="action-sep" aria-hidden />
              <button className="btn action-btn" onClick={() => setEditOpen(true)}>
                <Pencil size={15} aria-hidden /> Edit
              </button>
              <button className="btn action-btn" onClick={() => setShareOpen(true)} title="Share this lead with a teammate in Messages"
                aria-label="Share in team chat">
                <Share2 size={15} aria-hidden /><span className="action-label">Share</span>
              </button>
              {/* Secondary actions (reassign, follow-up, timeline, delete) live in the Lead Actions drawer. */}
              <button ref={moreBtnRef} className="btn btn-icon action-btn" onClick={() => setActionsOpen(true)}
                aria-label="More lead actions" aria-haspopup="dialog" aria-expanded={actionsOpen} title="More actions">
                <MoreHorizontal size={17} />
              </button>
            </div>
          </div>

          <div className="lead-facts">
            <div>
              <div className="fact-label">Deal value</div>
              <div className="fact-value big">{money(lead.expectedValue)}</div>
            </div>
            <div>
              <div className="fact-label">Owner</div>
              <div className="fact-value"><Person user={lead.owner} /></div>
            </div>
            <div>
              <div className="fact-label">Next follow-up</div>
              <div className="fact-value">
                {!followUpReq.data ? <Skeleton h={18} w={90} />
                  : openFollowUps[0] ? <><FollowUpBadge status={openFollowUps[0].status} /><span className="num" style={{ fontSize: 13.5, fontWeight: 520 }}>{dueLabel(openFollowUps[0].dueDate)}</span></>
                  : <span className="muted" style={{ fontWeight: 500, fontSize: 13.5 }}>None scheduled</span>}
              </div>
            </div>
            <div>
              <div className="fact-label">Source</div>
              <div className="fact-value">{SOURCE_LABEL[lead.source]}</div>
            </div>
          </div>
        </section>
      )}

      <div className="page-tabs" role="tablist" aria-label="Lead sections" onKeyDown={onTabKey}>
        {tabs.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" className="page-tab" aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}>
            {t.label}
            {t.count !== undefined && <span className="tab-count">{t.count}</span>}
          </button>
        ))}
      </div>

      <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'overview' && (
          <div className="detail-grid" style={{ marginTop: 0 }}>
            <div className="dash-col">
              <Card id="deal-progress" title="Deal Progress"
                subtitle="New → Contacted → Qualified → Proposal Sent → Won / Lost">
                {!lead ? <Skeleton h={150} /> : (
                  <DealProgress lead={lead} lostFrom={lostFromStage(activityReq.data)} movingTo={movingTo}
                    onMove={moveTo} onEditValue={() => setEditOpen(true)} />
                )}
              </Card>

              {lead?.stage === 'WON' && <ProjectCard leadId={lead.id} />}

              <Card id="overview-fu" title="Upcoming Follow-ups"
                action={<button className="card-link link-btn" onClick={() => setTab('follow-ups')}>Manage <ArrowRight size={14} /></button>}>
                {!followUpReq.data ? <Skeleton h={60} />
                  : openFollowUps.length === 0 ? <p className="muted">No open follow-ups. Schedule one from the Follow-ups tab.</p>
                  : (
                    <ul className="fu-list">
                      {openFollowUps.slice(0, 3).map((f) => (
                        <li key={f.id} className={`fu-row ${f.status === 'OVERDUE' ? 'overdue' : f.status === 'DUE_TODAY' ? 'today' : ''}`}>
                          <div className="fu-main">
                            <div className="fu-title">{f.title}</div>
                            <div className="fu-meta"><span className="num">{dueLabel(f.dueDate)}</span><span aria-hidden>·</span><Person user={f.assignee} /></div>
                          </div>
                          <FollowUpBadge status={f.status} />
                        </li>
                      ))}
                    </ul>
                  )}
              </Card>

              <Card id="recent" title="Recent Activity"
                action={<button className="card-link link-btn" onClick={() => setTab('timeline')}>Full timeline <ArrowRight size={14} /></button>}>
                {activityReq.error ? <ErrorState error={activityReq.error} onRetry={activityReq.reload} />
                  : !activityReq.data ? <Skeleton h={80} />
                  : activityReq.data.length === 0 ? <p className="muted">No history yet.</p>
                  : <LeadTimeline activities={activityReq.data} limit={3} />}
              </Card>
            </div>

            <div className="dash-col side-col">
            {lead && <AiAssistantCard lead={lead} onSendWhatsApp={openWhatsApp} />}
            <Card id="lead-info" title="Lead Information" className="info-card">
              {!lead ? <Skeleton h={160} /> : (
                <div className="info-list">
                  <InfoRow icon={<UserRound size={15} />} label="Contact">{lead.name}</InfoRow>
                  <InfoRow icon={<Mail size={15} />} label="Email" copy={lead.email}>
                    <a href={`mailto:${lead.email}`}>{lead.email}</a>
                  </InfoRow>
                  <InfoRow icon={<Phone size={15} />} label="Phone" copy={lead.phone ?? undefined}>
                    {lead.phone ? <a href={tel}>{lead.phone}</a> : <span className="muted">Not provided</span>}
                  </InfoRow>
                  <InfoRow icon={<Building2 size={15} />} label="Company">{lead.company}</InfoRow>
                  <InfoRow icon={<Tag size={15} />} label="Source">{SOURCE_LABEL[lead.source]}</InfoRow>
                  <InfoRow icon={<CalendarDays size={15} />} label="Created">{dateTime(lead.createdAt)}</InfoRow>
                  <InfoRow icon={<Clock3 size={15} />} label="Last updated">{dateTime(lead.updatedAt)}</InfoRow>
                  {lead.closedAt && <InfoRow icon={<Check size={15} />} label="Closed">{dateTime(lead.closedAt)}</InfoRow>}
                  {lead.lostReason && <InfoRow icon={<XCircle size={15} />} label="Lost reason">{lead.lostReason}</InfoRow>}
                </div>
              )}
            </Card>
            </div>
          </div>
        )}

        {tab === 'follow-ups' && (
          <LeadFollowUps
            items={followUpReq.data}
            loading={followUpReq.loading && !followUpReq.data}
            error={followUpReq.error}
            onRetry={followUpReq.reload}
            onChanged={() => { followUpReq.reload(); activityReq.reload() }}
            onSchedule={lead ? () => setFollowUpOpen(true) : undefined}
          />
        )}

        {tab === 'timeline' && (
          <Card id="timeline" title="Timeline"
            subtitle="Everything that happened to this lead, newest first. Recorded automatically by the server.">
            {activityReq.error ? <ErrorState error={activityReq.error} onRetry={activityReq.reload} />
              : !activityReq.data ? Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={44} style={{ marginBottom: 14 }} />)
              : activityReq.data.length === 0 ? <EmptyState title="No history yet" />
              : <LeadTimeline activities={activityReq.data} />}
          </Card>
        )}
      </div>

      <LeadFormModal open={editOpen} lead={lead} onClose={() => setEditOpen(false)}
        onSaved={(saved) => { setEditOpen(false); setActionsOpen(false); applyLead(saved) }} />
      <StageChangeDialog lead={terminalTarget ? lead : null} target={terminalTarget}
        onClose={() => setTerminalTarget(null)}
        onChanged={(updated) => { setTerminalTarget(null); applyLead(updated) }} />
      <ConfirmDialog open={deleteOpen} title={`Delete ${lead?.company ?? 'lead'}?`} busy={deleteBusy}
        message={<>This permanently deletes <strong>{lead?.name}</strong>, its follow-ups and its history. This action cannot be undone.</>}
        confirmLabel="Delete Lead" onConfirm={confirmDelete} onClose={() => setDeleteOpen(false)} />
      {lead && (
        <FollowUpModal open={followUpOpen} mode="create" lead={lead}
          onClose={() => setFollowUpOpen(false)}
          onSaved={() => { setFollowUpOpen(false); setActionsOpen(false); followUpReq.reload(); activityReq.reload() }} />
      )}
      {lead && isAdmin && (
        <ReassignModal open={reassignOpen} lead={lead}
          openFollowUpsForOwner={openFollowUps.filter((f) => f.assignee.id === lead.owner.id).length}
          onClose={() => setReassignOpen(false)}
          onSaved={(updated) => { setReassignOpen(false); setActionsOpen(false); applyLead(updated); followUpReq.reload() }} />
      )}
      {lead && (
        <WhatsAppDrawer open={waOpen} leadId={lead.id} initialText={waText}
          onClose={() => setWaOpen(false)}
          onChanged={() => activityReq.reload()}
          onEditLead={() => { setWaOpen(false); setEditOpen(true) }} />
      )}
      {lead && (
        <ShareInChatModal open={shareOpen} onClose={() => setShareOpen(false)} leadId={lead.id} title={lead.company} />
      )}
      {/* The drawer only lists actions; each opens the existing flow on top of it. A completed
          action closes the drawer too; cancelling returns to the drawer. */}
      {lead && (
        <LeadActionsDrawer
          open={actionsOpen}
          lead={lead}
          isAdmin={isAdmin}
          onClose={() => setActionsOpen(false)}
          onReassign={() => setReassignOpen(true)}
          onFollowUp={() => setFollowUpOpen(true)}
          onTimeline={() => {
            setActionsOpen(false)
            setTab('timeline')
            requestAnimationFrame(() => {
              const t = document.getElementById('tab-timeline')
              t?.focus({ preventScroll: true })
              t?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            })
          }}
          onDelete={() => setDeleteOpen(true)}
        />
      )}

    </>
  )
}

function InfoRow({ icon, label, children, copy }: { icon?: React.ReactNode; label: string; children: React.ReactNode; copy?: string }) {
  const toast = useToast()
  return (
    <div className="info-row">
      {icon}
      <div style={{ minWidth: 0 }}>
        <div className="k">{label}</div>
        <div className="v">{children}</div>
      </div>
      {copy && (
        <button className="btn btn-ghost btn-icon btn-sm copy-btn" aria-label={`Copy ${label.toLowerCase()}`}
          onClick={() => navigator.clipboard?.writeText(copy).then(() => toast.success(`${label} copied`)).catch(() => {})}>
          <Copy size={14} />
        </button>
      )}
    </div>
  )
}


function HeroSkeleton() {
  return (
    <div className="card lead-hero" aria-busy>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <Skeleton w={56} h={56} style={{ borderRadius: 16 }} />
        <div style={{ flex: 1 }}><Skeleton w="40%" h={24} /><Skeleton w="30%" h={14} style={{ marginTop: 10 }} /></div>
      </div>
      <Skeleton h={50} />
    </div>
  )
}
