import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowDown, ArrowUp, ArrowUpDown, CalendarPlus, Download, ExternalLink, MoreHorizontal, Pencil, Plus, Search, SearchX,
  SlidersHorizontal, Trash2, Upload, UserRoundCog, Users, X,
} from 'lucide-react'
import { api } from '../api/client'
import type { ApiError } from '../api/client'
import type { Lead, LeadFilterState, SavedView } from '../api/types'
import { useAuth } from '../auth/AuthContext'
import { useApi } from '../lib/useApi'
import { useUsers } from '../lib/useUsers'
import { useFilterFields } from '../lib/useFilterFields'
import { SOURCES, SOURCE_LABEL, STAGES, STAGE_LABEL, dueLabel, money, shortDate } from '../lib/format'
import { columnById, loadLayout, saveLayout, type ColumnLayout, type LeadColumn } from '../lib/leadColumns'
import { ColumnsMenu } from '../components/leads/ColumnsMenu'
import { nextFollowUpByLead } from '../lib/followUps'
import {
  EMPTY_FILTERS, activeFilterCount, conditionLabel, fromSavedView, readFilters, toViewDefinition, writeFilters,
  type SystemView,
} from '../lib/leadFilters'
import { EmptyState, ErrorState, FollowUpBadge, Person, Skeleton, StageBadge } from '../components/ui'
import { PageHeader } from '../components/PageHeader'
import { Pagination } from '../components/Pagination'
import { LeadFormModal } from '../components/LeadFormModal'
import { ConfirmDialog } from '../components/Modal'
import { Popover } from '../components/Popover'
import { useToast } from '../components/Toast'
import { FilterDrawer } from '../components/leads/FilterDrawer'
import { FilterSummary } from '../components/leads/FilterSummary'
import { SavedViewsMenu } from '../components/leads/SavedViewsMenu'
import { SaveViewDialog } from '../components/leads/SaveViewDialog'
import { FollowUpModal } from '../components/lead/FollowUpModal'
import { ReassignModal } from '../components/lead/ReassignModal'
import { ImportLeadsModal } from '../components/leads/ImportLeadsModal'

const PAGE_SIZES = [10, 25, 50, 100] // the API caps page size at 100
const DEFAULT_PAGE_SIZE = 10
const FILTER_KEYS = ['q', 'stage', 'ownerId', 'source', 'match', 'cond', 'view']

// The default saved view is applied once per user per page-load, and only on an unfiltered visit.
let defaultViewCheckedFor: number | null = null

export function LeadsPage() {
  const { user, isAdmin } = useAuth()
  const users = useUsers()
  const fields = useFilterFields()
  const toast = useToast()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  // ---------------------------------------------------------------- state from URL
  const filters = readFilters(params)
  const page = Math.max(0, Number(params.get('page') ?? 0))
  const sizeParam = Number(params.get('size'))
  const pageSize = PAGE_SIZES.includes(sizeParam) ? sizeParam : DEFAULT_PAGE_SIZE
  const sort = params.get('sort') ?? 'createdAt'
  const dir = (params.get('dir') as 'asc' | 'desc') ?? 'desc'
  const activeView = params.get('view')
  const key = params.toString()

  // All filtering, sorting and paging happen in the database via POST /leads/search.
  const { data, error, loading, reload } = useApi(() => api.searchLeads({
    q: filters.q || undefined,
    stage: filters.stage || undefined,
    ownerId: filters.ownerId ? Number(filters.ownerId) : undefined,
    source: filters.source || undefined,
    match: filters.match,
    conditions: filters.conditions,
    page, size: pageSize, sort, dir,
  }), [key])

  // Unfiltered totals for the header/footer (already scoped per role by the server).
  const summary = useApi(() => api.dashboard(), [])

  // One request for all open follow-ups, mapped to each lead's soonest one (no per-row calls).
  const openFollowUps = useApi(() => api.followUps(), [])
  const nextFollowUp = useMemo(() => nextFollowUpByLead(openFollowUps.data ?? []), [openFollowUps.data])

  const views = useApi(() => api.savedViews(), [])

  // Column order/visibility: the user's own layout, remembered in this browser.
  const [layout, setLayoutState] = useState<ColumnLayout>(() => loadLayout(user?.id))
  function setLayout(next: ColumnLayout) {
    setLayoutState(next)
    saveLayout(user?.id, next)
  }
  const columns = layout.order.filter((id) => !layout.hidden.includes(id)).map(columnById)
  const isShown = (id: LeadColumn['id']) => !layout.hidden.includes(id)

  function applyFilters(f: LeadFilterState, view?: string) {
    setParams(writeFilters(params, f, view), { replace: false })
  }

  function setParam(changes: Record<string, string | undefined>, resetPage = true) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (resetPage) next.delete('page')
    setParams(next, { replace: true })
  }

  // Changing any filter by hand means we're no longer exactly on a saved view (writeFilters drops `view`).
  const updateFilters = (patch: Partial<LeadFilterState>) => applyFilters({ ...filters, ...patch })
  const clearAll = () => { setSearch(''); applyFilters({ ...EMPTY_FILTERS }) }

  function refreshAll() {
    reload()
    summary.reload()
    openFollowUps.reload()
  }

  // Apply the user's default view on a plain, unfiltered visit.
  useEffect(() => {
    if (!user || !views.data || defaultViewCheckedFor === user.id) return
    defaultViewCheckedFor = user.id
    const unfiltered = FILTER_KEYS.every((k) => !params.has(k))
    const def = views.data.find((v) => v.isDefault)
    if (unfiltered && def) setParams(writeFilters(params, fromSavedView(def), `saved:${def.id}`), { replace: true })
  }, [user, views.data, params, setParams])

  // ---------------------------------------------------------------- search box (debounced into the URL; Enter applies now)
  const [search, setSearch] = useState(filters.q ?? '')
  useEffect(() => {
    const q = params.get('q') ?? ''
    setSearch((s) => (s.trim() === q ? s : q)) // only sync when the URL changed externally (e.g. back button)
  }, [params])
  const commitSearch = (value: string) => {
    if ((params.get('q') ?? '') !== value.trim()) setParam({ q: value.trim() || undefined, view: undefined })
  }
  useEffect(() => {
    const t = setTimeout(() => commitSearch(search), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  // ---------------------------------------------------------------- dialogs
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [saveDraft, setSaveDraft] = useState<LeadFilterState | null>(null)
  const [editingView, setEditingView] = useState<SavedView | null>(null)
  const [deletingView, setDeletingView] = useState<SavedView | null>(null)
  const [viewBusy, setViewBusy] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Lead | null>(null)
  const [deleting, setDeleting] = useState<Lead | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [followUpFor, setFollowUpFor] = useState<Lead | null>(null)
  const [reassigning, setReassigning] = useState<Lead | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [exporting, setExporting] = useState(false)

  /** Server-side export with the same filters and sort as the list; the backend enforces permissions. */
  async function exportLeads() {
    setExporting(true)
    try {
      const { count, filename } = await api.exportLeads({
        q: filters.q || undefined,
        stage: filters.stage || undefined,
        ownerId: filters.ownerId ? Number(filters.ownerId) : undefined,
        source: filters.source || undefined,
        match: filters.match,
        conditions: filters.conditions,
        sort, dir,
      })
      toast.success(`Exported ${count ?? ''} lead${count === 1 ? '' : 's'} to ${filename}`)
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setExporting(false)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    setDeleteBusy(true)
    try {
      await api.deleteLead(deleting.id)
      toast.success(`${deleting.name} deleted`)
      setDeleting(null)
      // Step back a page if we just removed the last row on this one.
      if (data && data.content.length === 1 && page > 0) setParam({ page: String(page - 1) }, false)
      else reload()
      summary.reload()
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setDeleteBusy(false)
    }
  }

  async function saveView(name: string, isDefault: boolean) {
    if (!saveDraft) return
    const created = await api.createSavedView({ name, isDefault, definition: toViewDefinition(saveDraft) })
    toast.success(`Saved view “${created.name}”`)
    setSaveDraft(null)
    setDrawerOpen(false)
    applyFilters(saveDraft, `saved:${created.id}`)
    views.reload()
  }

  async function editView(name: string, isDefault: boolean) {
    if (!editingView) return
    await api.updateSavedView(editingView.id, { name, isDefault })
    toast.success('View updated')
    setEditingView(null)
    views.reload()
  }

  async function confirmDeleteView() {
    if (!deletingView) return
    setViewBusy(true)
    try {
      await api.deleteSavedView(deletingView.id)
      toast.success(`Deleted view “${deletingView.name}”`)
      if (activeView === `saved:${deletingView.id}`) setParam({ view: undefined }, false)
      setDeletingView(null)
      views.reload()
    } catch (e) {
      toast.error((e as ApiError).message)
    } finally {
      setViewBusy(false)
    }
  }

  const filterCount = activeFilterCount(filters)
  const anyFilter = filterCount > 0 || !!filters.q
  const totalLeads = summary.data?.totalLeads

  function sortHeader(field: string, label: string, className?: string) {
    const active = sort === field
    const nextDir = active && dir === 'desc' ? 'asc' : 'desc'
    return (
      <th className={className} aria-sort={active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        {/* New sort order starts from the first page. */}
        <button className={`th-sort${active ? ' active' : ''}`} onClick={() => setParam({ sort: field, dir: nextDir })}
          title={`Sort by ${label.toLowerCase()}`}>
          {label}
          {active
            ? (dir === 'asc' ? <ArrowUp size={13} aria-hidden /> : <ArrowDown size={13} aria-hidden />)
            : <ArrowUpDown size={12} className="sort-idle" aria-hidden />}
        </button>
      </th>
    )
  }

  const first = data ? data.page * data.size + 1 : 0
  const last = data ? data.page * data.size + data.content.length : 0
  const footerSummary = data && (
    anyFilter
      ? <>Showing <strong>{first}–{last}</strong> of <strong>{data.totalElements.toLocaleString('en-IN')}</strong> matching lead{data.totalElements === 1 ? '' : 's'}
        {totalLeads !== undefined && <span className="muted"> · {totalLeads.toLocaleString('en-IN')} total</span>}</>
      : <>Showing <strong>{first}–{last}</strong> of <strong>{data.totalElements.toLocaleString('en-IN')}</strong> lead{data.totalElements === 1 ? '' : 's'}</>
  )

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle={
          <>
            Manage and track all your sales leads.
            <span className="header-stats" aria-live="polite">
              {summary.data ? (
                <>
                  <span><strong className="num">{summary.data.totalLeads.toLocaleString('en-IN')}</strong> total lead{summary.data.totalLeads === 1 ? '' : 's'}</span>
                  <span aria-hidden>·</span>
                  <span><strong className="num">{money(summary.data.openPipelineValue)}</strong> open pipeline</span>
                  {anyFilter && data && (
                    <>
                      <span aria-hidden>·</span>
                      <span className="header-stats-match"><strong className="num">{data.totalElements.toLocaleString('en-IN')}</strong> matching</span>
                    </>
                  )}
                </>
              ) : <Skeleton h={14} w={220} />}
            </span>
          </>
        }
        actions={<>
          <button className="btn" onClick={() => setImportOpen(true)}>
            <Upload size={15} /> Import
          </button>
          <button className="btn" onClick={exportLeads} disabled={exporting || !data || data.totalElements === 0}
            title={anyFilter ? 'Exports the leads matching the current filters' : 'Exports all leads you can see'}>
            {exporting ? <span className="spinner" aria-hidden /> : <Download size={15} />} Export
          </button>
          <button className="btn btn-primary" onClick={() => { setEditing(null); setFormOpen(true) }}>
            <Plus size={16} /> Add Lead
          </button>
        </>}
      />

      <div className="card leads-card">
        <div className="toolbar leads-toolbar" role="search">
          <div className="input-affix search">
            <Search size={16} aria-hidden />
            <label htmlFor="lead-search" className="sr-only">Search leads by name, company, email or phone</label>
            <input id="lead-search" className="input" placeholder="Search name, company, email or phone…" value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') commitSearch(search) }} />
            {search && (
              <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </div>

          <div className="quick-filters">
            <label className="sr-only" htmlFor="f-stage">Stage</label>
            <select id="f-stage" className={`select${filters.stage ? ' is-set' : ''}`} value={filters.stage}
              onChange={(e) => updateFilters({ stage: e.target.value as LeadFilterState['stage'] })}>
              <option value="">All stages</option>
              {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}
            </select>
            {isAdmin && (
              <>
                <label className="sr-only" htmlFor="f-owner">Owner</label>
                <select id="f-owner" className={`select${filters.ownerId ? ' is-set' : ''}`} value={filters.ownerId}
                  onChange={(e) => updateFilters({ ownerId: e.target.value })}>
                  <option value="">All owners</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </>
            )}
            <label className="sr-only" htmlFor="f-source">Source</label>
            <select id="f-source" className={`select${filters.source ? ' is-set' : ''}`} value={filters.source}
              onChange={(e) => updateFilters({ source: e.target.value as LeadFilterState['source'] })}>
              <option value="">All sources</option>
              {SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}
            </select>
          </div>

          <div className="toolbar-buttons">
            <ColumnsMenu layout={layout} onChange={setLayout} />
            <button type="button" className={`btn toolbar-btn${filterCount ? ' has-count' : ''}`} onClick={() => setDrawerOpen(true)}
              aria-label={filterCount ? `Filters, ${filterCount} active` : 'Filters'} aria-haspopup="dialog">
              <SlidersHorizontal size={16} aria-hidden /> Filters
              {filterCount > 0 && <span className="filter-badge" aria-hidden><span className="filter-badge-dot" />{filterCount}</span>}
            </button>
            <SavedViewsMenu
              views={views.data ?? []}
              loading={views.loading && !views.data}
              activeView={activeView}
              isAdmin={isAdmin}
              canSave={anyFilter}
              onSaveCurrent={() => setSaveDraft(filters)}
              onApplySaved={(v) => applyFilters(fromSavedView(v), `saved:${v.id}`)}
              onApplySystem={(v: SystemView) => user && applyFilters(v.build({ userId: user.id }), `system:${v.id}`)}
              onEdit={setEditingView}
              onDelete={setDeletingView}
            />
          </div>
        </div>

        <FilterSummary
          filters={filters}
          fields={fields}
          users={users}
          total={data?.totalElements}
          loading={loading}
          onRemoveQuick={(k) => { if (k === 'q') setSearch(''); updateFilters({ [k]: '' }) }}
          onRemoveCondition={(i) => updateFilters({ conditions: filters.conditions.filter((_, j) => j !== i) })}
          onClearAll={clearAll}
        />

        <div className="table-progress-slot">{loading && data && <div className="table-progress" role="progressbar" aria-label="Loading leads" />}</div>

        {error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !loading && data && data.content.length === 0 ? (
          anyFilter ? (
            <EmptyState icon={<SearchX size={20} />} title="No leads found"
              action={<button className="btn" onClick={clearAll}><X size={14} /> Clear filters</button>}>
              Try adjusting your search or filters.
            </EmptyState>
          ) : (
            <EmptyState icon={<Users size={20} />} title="No leads yet"
              action={<button className="btn btn-primary" onClick={() => setFormOpen(true)}><Plus size={16} /> Add Lead</button>}>
              Create your first lead to start building your pipeline.
            </EmptyState>
          )
        ) : (
          <div className="table-wrap" aria-busy={loading}>
            <table className="table responsive leads-table">
              <thead>
                <tr>
                  {columns.map((col) => (
                    <Fragment key={col.id}>
                      {col.sort ? sortHeader(col.sort, col.label, col.className) : <th className={col.className}>{col.label}</th>}
                    </Fragment>
                  ))}
                  <th className="right c-actions"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {loading && !data
                  ? Array.from({ length: Math.min(pageSize, 10) }, (_, i) => (
                    <tr key={i} className="skeleton-row">
                      {columns.map((col) => (
                        <td key={col.id} className={col.className}>
                          {col.id === 'lead'
                            ? <><Skeleton h={14} w="70%" /><Skeleton h={11} w="40%" style={{ marginTop: 6 }} /></>
                            : <Skeleton h={14} w="75%" style={col.id === 'value' ? { marginLeft: 'auto' } : undefined} />}
                        </td>
                      ))}
                      <td className="right c-actions"><Skeleton h={22} w={22} style={{ marginLeft: 'auto' }} /></td>
                    </tr>
                  ))
                  : data?.content.map((lead) => {
                    const next = nextFollowUp.get(lead.id)
                    const closed = lead.allowedNextStages.length === 0
                    return (
                      <tr key={lead.id} className="clickable" onClick={() => navigate(`/leads/${lead.id}`)}>
                        {columns.map((col) => {
                          switch (col.id) {
                            case 'lead': return (
                              <td key={col.id} className="c-lead">
                                <Link to={`/leads/${lead.id}`} className="cell-primary" onClick={(e) => e.stopPropagation()}>{lead.name}</Link>
                                {!isShown('source') && <div className="cell-secondary">{lead.source ? SOURCE_LABEL[lead.source] : 'No source'}</div>}
                                <div className="cell-secondary show-sm">{lead.company}</div>
                              </td>
                            )
                            case 'company': return <td key={col.id} className="c-company cell-company">{lead.company}</td>
                            case 'email': return (
                              <td key={col.id} className="c-email">
                                <a href={`mailto:${lead.email}`} className="cell-link" title={lead.email} onClick={(e) => e.stopPropagation()}>{lead.email}</a>
                              </td>
                            )
                            case 'phone': return (
                              <td key={col.id} className="c-phone num">
                                {lead.phone
                                  ? <a href={`tel:${lead.phone.replace(/[^+\d]/g, '')}`} className="cell-link" onClick={(e) => e.stopPropagation()}>{lead.phone}</a>
                                  : <span className="no-fu">No phone</span>}
                              </td>
                            )
                            case 'source': return <td key={col.id} className="c-source">{lead.source ? SOURCE_LABEL[lead.source] : '—'}</td>
                            case 'stage': return <td key={col.id} className="c-stage"><StageBadge stage={lead.stage} /></td>
                            case 'value': return <td key={col.id} className="right num c-value cell-value">{money(lead.expectedValue)}</td>
                            case 'owner': return <td key={col.id} className="c-owner"><Person user={lead.owner} /></td>
                            case 'nextFollowUp': return (
                              <td key={col.id} className="c-fu">
                                {next ? (
                                  <span className="next-fu">
                                    <FollowUpBadge status={next.status} />
                                    <span className="cell-secondary num">{dueLabel(next.dueDate)}</span>
                                  </span>
                                ) : (
                                  <span className="no-fu">{closed ? '—' : 'No follow-up scheduled'}</span>
                                )}
                              </td>
                            )
                            case 'created': return <td key={col.id} className="c-date num" title={new Date(lead.createdAt).toLocaleString()}>{shortDate(lead.createdAt)}</td>
                            case 'updated': return <td key={col.id} className="c-date num" title={new Date(lead.updatedAt).toLocaleString()}>{shortDate(lead.updatedAt)}</td>
                          }
                        })}
                        <td className="right c-actions" onClick={(e) => e.stopPropagation()}>
                          <Popover label={`Actions for ${lead.name}`} trigger={<MoreHorizontal size={16} />} className="btn btn-ghost btn-icon btn-sm row-menu">
                            {(close) => (
                              <>
                                <button className="menu-item" onClick={() => { close(); navigate(`/leads/${lead.id}`) }}>
                                  <ExternalLink size={14} /> View lead
                                </button>
                                <button className="menu-item" onClick={() => { close(); setEditing(lead); setFormOpen(true) }}>
                                  <Pencil size={14} /> Edit
                                </button>
                                <button className="menu-item" onClick={() => { close(); setFollowUpFor(lead) }}>
                                  <CalendarPlus size={14} /> Add follow-up
                                </button>
                                {isAdmin && (
                                  <button className="menu-item" onClick={() => { close(); setReassigning(lead) }}>
                                    <UserRoundCog size={14} /> Reassign
                                  </button>
                                )}
                                <div className="menu-sep" />
                                <button className="menu-item danger" onClick={() => { close(); setDeleting(lead) }}>
                                  <Trash2 size={14} /> Delete
                                </button>
                              </>
                            )}
                          </Popover>
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        )}

        {data && data.totalElements > 0 && (
          <Pagination
            summary={footerSummary}
            page={data.page}
            pageCount={data.totalPages}
            onPage={(p) => setParam({ page: p ? String(p) : undefined }, false)}
            pageSize={pageSize}
            pageSizes={PAGE_SIZES}
            onPageSize={(s) => setParam({ size: s === DEFAULT_PAGE_SIZE ? undefined : String(s) })}
            disabled={loading}
          />
        )}
      </div>

      <FilterDrawer
        open={drawerOpen}
        initial={filters}
        fields={fields}
        users={users}
        isAdmin={isAdmin}
        onClose={() => setDrawerOpen(false)}
        onApply={(f) => { setDrawerOpen(false); applyFilters(f) }}
        onSaveView={setSaveDraft}
      />
      <SaveViewDialog
        open={!!saveDraft}
        mode="create"
        summary={saveDraft ? describe(saveDraft, fields) : undefined}
        onClose={() => setSaveDraft(null)}
        onSubmit={saveView}
      />
      <SaveViewDialog
        open={!!editingView}
        mode="edit"
        initialName={editingView?.name}
        initialDefault={editingView?.isDefault}
        onClose={() => setEditingView(null)}
        onSubmit={editView}
      />
      <ConfirmDialog
        open={!!deletingView}
        title="Delete saved view?"
        message={<>“<strong>{deletingView?.name}</strong>” will be removed. Your leads are not affected.</>}
        confirmLabel="Delete view"
        busy={viewBusy}
        onConfirm={confirmDeleteView}
        onClose={() => setDeletingView(null)}
      />
      <LeadFormModal
        open={formOpen}
        lead={editing}
        users={users}
        onClose={() => setFormOpen(false)}
        onSaved={(saved) => {
          setFormOpen(false)
          if (editing) refreshAll()
          else navigate(`/leads/${saved.id}`)
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        title={`Delete ${deleting?.company ?? 'lead'}?`}
        message={<>This permanently deletes <strong>{deleting?.name}</strong>, its follow-ups and its history. This action cannot be undone.</>}
        confirmLabel="Delete Lead"
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
      <FollowUpModal
        open={!!followUpFor}
        mode="create"
        lead={followUpFor}
        onClose={() => setFollowUpFor(null)}
        onSaved={() => { setFollowUpFor(null); openFollowUps.reload() }}
      />
      <ImportLeadsModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={(r) => { if (r.imported > 0) refreshAll() }}
      />
      {reassigning && isAdmin && (
        <ReassignModal
          open
          lead={reassigning}
          openFollowUpsForOwner={(openFollowUps.data ?? []).filter((f) => f.leadId === reassigning.id && f.assignee.id === reassigning.owner.id).length}
          onClose={() => setReassigning(null)}
          onSaved={() => { setReassigning(null); refreshAll() }}
        />
      )}
    </>
  )
}

/** One-line description of what a view will save, shown in the save dialog. */
function describe(f: LeadFilterState, fields: ReturnType<typeof useFilterFields>) {
  // Quick filters always combine with AND; only the advanced conditions follow the match mode.
  const quick = [
    f.q && `Search “${f.q}”`,
    f.stage && `Stage: ${STAGE_LABEL[f.stage]}`,
    f.source && `Source: ${SOURCE_LABEL[f.source]}`,
    f.ownerId && 'Owner filter',
  ].filter(Boolean)
  const conds = f.conditions.map((c) => conditionLabel(c, fields)).join(f.match === 'ANY' ? ' or ' : ' and ')
  const parts = [...quick, conds ? (quick.length && f.match === 'ANY' && f.conditions.length > 1 ? `(${conds})` : conds) : '']
    .filter(Boolean)
  return parts.length ? `Saves: ${parts.join(' · ')}` : undefined
}
