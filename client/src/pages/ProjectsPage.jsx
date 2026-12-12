import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  CirclePause,
  CirclePlus,
  ClipboardList,
  FolderKanban,
  Search,
  Wallet,
} from 'lucide-react'
import { hasPermission } from '../config/permissions'
import ProjectProgress from '../components/ProjectProgress'
import { projectApi } from '../services/projectApi'
import {
  formatCurrency,
  formatDate,
  projectPriorityLabels,
  projectStatusLabels,
  projectTypeLabels,
} from '../utils/projectDisplay'

const selectClass = 'rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100'

function StatusBadge({ status }) {
  const styles = {
    planning: 'bg-slate-100 text-slate-700',
    active: 'bg-emerald-50 text-emerald-700',
    'on-hold': 'bg-amber-50 text-amber-700',
    completed: 'bg-blue-50 text-blue-700',
    cancelled: 'bg-rose-50 text-rose-700',
  }
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status] || styles.planning}`}>
      {projectStatusLabels[status] || status}
    </span>
  )
}

function PriorityBadge({ priority }) {
  const styles = {
    low: 'bg-slate-100 text-slate-600',
    medium: 'bg-sky-50 text-sky-700',
    high: 'bg-orange-50 text-orange-700',
    critical: 'bg-rose-50 text-rose-700',
  }
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[priority] || styles.medium}`}>
      {projectPriorityLabels[priority] || priority}
    </span>
  )
}

function SummaryCard({ label, value, icon: Icon, tone = 'slate' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700',
    orange: 'bg-orange-50 text-orange-700',
    green: 'bg-emerald-50 text-emerald-700',
    blue: 'bg-blue-50 text-blue-700',
    amber: 'bg-amber-50 text-amber-700',
  }
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tones[tone]}`}>
          <Icon className="size-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 text-2xl font-bold tracking-tight text-slate-950">{value}</p>
    </article>
  )
}

function ProjectCard({ project }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-orange-200 hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/projects/${project._id}`} className="font-semibold text-slate-900 hover:text-orange-700">
            {project.projectName}
          </Link>
          <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">{project.projectCode}</p>
        </div>
        <StatusBadge status={project.status} />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-2 text-sm text-slate-600 sm:grid-cols-2">
        <p><span className="text-slate-400">Client:</span> {project.clientName}</p>
        <p><span className="text-slate-400">Location:</span> {project.location}</p>
        <p><span className="text-slate-400">Manager:</span> {project.projectManagerId?.fullName || 'Unassigned'}</p>
        <p><span className="text-slate-400">Budget:</span> {formatCurrency(project.budget)}</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <PriorityBadge priority={project.priority} />
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
          {projectTypeLabels[project.projectType] || project.projectType}
        </span>
      </div>
      <div className="mt-5">
        <ProjectProgress value={project.progress} />
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-500">
        <span>{formatDate(project.startDate)} – {formatDate(project.expectedEndDate)}</span>
        <Link to={`/projects/${project._id}`} className="inline-flex items-center gap-1 font-semibold text-orange-700 hover:text-orange-800">
          Details <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </article>
  )
}

export default function ProjectsPage() {
  const user = useSelector((state) => state.auth.user)
  const location = useLocation()
  const [summary, setSummary] = useState(null)
  const [managers, setManagers] = useState([])
  const [projects, setProjects] = useState([])
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 0 })
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [projectType, setProjectType] = useState('')
  const [priority, setPriority] = useState('')
  const [projectManagerId, setProjectManagerId] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [summaryError, setSummaryError] = useState('')
  const [listError, setListError] = useState('')
  const [notice] = useState(location.state?.notice || '')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      projectApi.summary(controller.signal),
      projectApi.managers(controller.signal),
    ])
      .then(([nextSummary, nextManagers]) => {
        setSummary(nextSummary)
        setManagers(nextManagers)
        setSummaryError('')
      })
      .catch((error) => {
        if (error.code !== 'ERR_CANCELED') {
          setSummaryError(error.response?.data?.message || 'Project summary is temporarily unavailable.')
        }
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setLoading(true)
      setListError('')
      const params = { page, limit: 9, sort }
      if (search.trim()) params.search = search.trim()
      if (status) params.status = status
      if (projectType) params.projectType = projectType
      if (priority) params.priority = priority
      if (projectManagerId) params.projectManagerId = projectManagerId
      projectApi.list(params, controller.signal)
        .then((response) => {
          setProjects(response.data)
          setMeta(response.meta)
        })
        .catch((error) => {
          if (error.code !== 'ERR_CANCELED') {
            setListError(error.response?.data?.message || 'Projects could not be loaded.')
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    }, search ? 250 : 0)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [page, priority, projectManagerId, projectType, search, sort, status])

  function updateFilter(setter) {
    return (event) => {
      setter(event.target.value)
      setPage(1)
    }
  }

  const summaryCards = [
    { label: 'Total Projects', value: summary?.totalProjects ?? '—', icon: FolderKanban, tone: 'slate' },
    { label: 'Active Projects', value: summary?.activeProjects ?? '—', icon: ClipboardList, tone: 'green' },
    { label: 'Planning Projects', value: summary?.planningProjects ?? '—', icon: CalendarDays, tone: 'blue' },
    { label: 'Completed Projects', value: summary?.completedProjects ?? '—', icon: CheckCircle2, tone: 'green' },
    { label: 'On Hold Projects', value: summary?.onHoldProjects ?? '—', icon: CirclePause, tone: 'amber' },
    { label: 'Total Project Budget', value: summary ? formatCurrency(summary.totalBudget) : '—', icon: Wallet, tone: 'orange' },
  ]

  return (
    <div className="space-y-7">
      <nav className="text-sm text-slate-500" aria-label="Breadcrumb">
        <ol className="flex items-center gap-2">
          <li><Link className="hover:text-slate-800" to="/overview">Home</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-medium text-slate-800">Projects</li>
        </ol>
      </nav>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-orange-600">Project management</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Projects</h1>
          <p className="mt-1 text-sm text-slate-500">Track delivery, budgets, and teams across your authorized projects.</p>
        </div>
        {hasPermission(user?.role, 'projects:create') && (
          <Link to="/projects/new" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-orange-600">
            <CirclePlus className="size-4" />
            Create project
          </Link>
        )}
      </div>

      {summaryError && <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" role="alert">{summaryError}</p>}
      {notice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6" aria-label="Project summary">
        {summaryCards.map((card) => <SummaryCard key={card.label} {...card} />)}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Project portfolio</h2>
              <p className="mt-1 text-sm text-slate-500">{meta.total} projects in your current view</p>
            </div>
            <label className="relative block w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <input
                className="w-full rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
                placeholder="Search name or project code"
                aria-label="Search projects"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />
            </label>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <select className={selectClass} value={status} onChange={updateFilter(setStatus)} aria-label="Filter by status">
              <option value="">All statuses</option>
              {Object.entries(projectStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className={selectClass} value={projectType} onChange={updateFilter(setProjectType)} aria-label="Filter by project type">
              <option value="">All project types</option>
              {Object.entries(projectTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className={selectClass} value={priority} onChange={updateFilter(setPriority)} aria-label="Filter by priority">
              <option value="">All priorities</option>
              {Object.entries(projectPriorityLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <select className={selectClass} value={projectManagerId} onChange={updateFilter(setProjectManagerId)} aria-label="Filter by project manager">
              <option value="">All managers</option>
              {managers.map((manager) => <option key={manager._id} value={manager._id}>{manager.fullName}</option>)}
            </select>
            <select className={selectClass} value={sort} onChange={updateFilter(setSort)} aria-label="Sort projects">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="budget">Budget</option>
              <option value="completionDate">Expected completion</option>
            </select>
          </div>
        </div>

        {listError && <p className="m-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{listError}</p>}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Loading projects">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="animate-pulse rounded-xl border border-slate-200 p-5" key={index}>
                <div className="h-4 w-2/3 rounded bg-slate-100" />
                <div className="mt-3 h-3 w-1/3 rounded bg-slate-100" />
                <div className="mt-7 h-3 w-full rounded bg-slate-100" />
                <div className="mt-3 h-2 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : listError ? null : projects.length ? (
          <>
            <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
              {projects.map((project) => <ProjectCard key={project._id} project={project} />)}
            </div>
            <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-100 px-4 py-4 text-sm sm:flex-row">
              <p className="text-slate-500">Page {meta.page} of {Math.max(1, meta.totalPages)}</p>
              <div className="flex gap-2">
                <button className="rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40" type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
                <button className="rounded-lg border border-slate-200 px-3 py-2 font-medium text-slate-700 disabled:cursor-not-allowed disabled:opacity-40" type="button" disabled={page >= meta.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button>
              </div>
            </div>
          </>
        ) : (
          <div className="px-5 py-14 text-center">
            <FolderKanban className="mx-auto size-10 text-slate-300" />
            <h3 className="mt-4 font-semibold text-slate-900">{search || status || projectType || priority || projectManagerId ? 'No matching projects' : 'No projects yet'}</h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {search || status || projectType || priority || projectManagerId
                ? 'Try adjusting your filters or search terms.'
                : 'Create a project to start organizing delivery, budgets, and team assignments.'}
            </p>
            {hasPermission(user?.role, 'projects:create') && (
              <Link to="/projects/new" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600">
                <CirclePlus className="size-4" /> Create project
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
