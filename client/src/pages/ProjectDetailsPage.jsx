import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CircleDollarSign,
  ClipboardList,
  ContactRound,
  FileClock,
  LoaderCircle,
  MapPin,
  Plus,
  Trash2,
  Users,
} from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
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

const tabs = [
  { id: 'overview', label: 'Overview', icon: ClipboardList },
  { id: 'team', label: 'Team', icon: Users },
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'materials', label: 'Materials', icon: CircleDollarSign },
  { id: 'expenses', label: 'Expenses', icon: CircleDollarSign },
  { id: 'activity', label: 'Activity', icon: FileClock },
]

function StatusBadge({ status }) {
  const styles = {
    planning: 'bg-slate-100 text-slate-700',
    active: 'bg-emerald-50 text-emerald-700',
    'on-hold': 'bg-amber-50 text-amber-800',
    completed: 'bg-blue-50 text-blue-700',
    cancelled: 'bg-rose-50 text-rose-700',
  }
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[status] || styles.planning}`}>{projectStatusLabels[status] || status}</span>
}

function PriorityBadge({ priority }) {
  const styles = {
    low: 'bg-slate-100 text-slate-600',
    medium: 'bg-sky-50 text-sky-700',
    high: 'bg-orange-50 text-orange-700',
    critical: 'bg-rose-50 text-rose-700',
  }
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${styles[priority] || styles.medium}`}>{projectPriorityLabels[priority] || priority}</span>
}

function InfoCard({ label, value, icon: Icon }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Icon className="size-4 text-slate-400" />
        {label}
      </div>
      <p className="mt-2 break-words text-base font-semibold text-slate-900">{value || '—'}</p>
    </article>
  )
}

function PersonCard({ person, removable, onRemove, removing }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-full bg-orange-50 font-semibold text-orange-700">
          {person.fullName?.trim()?.[0]?.toUpperCase() || '?'}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-slate-900">{person.fullName}</p>
          <p className="truncate text-sm text-slate-500">{person.email}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">{person.role?.replaceAll('_', ' ')}</span>
        {removable && (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
            onClick={() => onRemove(person)}
            disabled={removing}
            aria-label={`Remove ${person.fullName} from project team`}
          >
            {removing ? <LoaderCircle className="size-3.5 animate-spin" /> : <Trash2 className="size-3.5" />}
            Remove
          </button>
        )}
      </div>
    </div>
  )
}

function TeamPanel({ projectId, manager, canManage }) {
  const [team, setTeam] = useState(null)
  const [eligible, setEligible] = useState([])
  const [selectedUser, setSelectedUser] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [removingId, setRemovingId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function loadTeam() {
    try {
      const results = await Promise.all([
        projectApi.team(projectId),
        canManage ? projectApi.eligibleMembers(projectId) : Promise.resolve([]),
      ])
      setTeam(results[0])
      setEligible(results[1])
      setSelectedUser((current) => results[1].some((person) => person._id === current) ? current : '')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Project team could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([
      projectApi.team(projectId),
      canManage ? projectApi.eligibleMembers(projectId) : Promise.resolve([]),
    ])
      .then(([nextTeam, nextEligible]) => {
        if (!active) return
        setTeam(nextTeam)
        setEligible(nextEligible)
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Project team could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [canManage, projectId])

  async function addMember(event) {
    event.preventDefault()
    if (!selectedUser) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await projectApi.addTeamMember(projectId, selectedUser)
      setNotice('Team member assigned.')
      setLoading(true)
      await loadTeam()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Team member could not be assigned.')
    } finally {
      setBusy(false)
    }
  }

  async function removeMember(person) {
    if (!window.confirm(`Remove ${person.fullName} from this project team?`)) return
    setRemovingId(person._id)
    setError('')
    setNotice('')
    try {
      await projectApi.removeTeamMember(projectId, person._id)
      setNotice(`${person.fullName} was removed from the team.`)
      setLoading(true)
      await loadTeam()
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Team member could not be removed.')
    } finally {
      setRemovingId('')
    }
  }

  if (loading) {
    return <div className="animate-pulse space-y-3" aria-label="Loading project team">
      <div className="h-20 rounded-xl bg-slate-100" />
      <div className="h-20 rounded-xl bg-slate-100" />
    </div>
  }

  return (
    <div className="space-y-5">
      {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}
      {notice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}

      <section className="space-y-3">
        <div>
          <h3 className="font-semibold text-slate-900">Project manager</h3>
          <p className="mt-1 text-sm text-slate-500">The project owner is included in the team automatically.</p>
        </div>
        {manager
          ? <PersonCard person={manager} removable={false} />
          : <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No project manager is assigned.</p>}
      </section>

      {canManage && (
        <form className="flex flex-col gap-3 rounded-xl border border-orange-100 bg-orange-50/50 p-4 sm:flex-row" onSubmit={addMember}>
          <label className="min-w-0 flex-1 text-sm font-medium text-slate-700" htmlFor="eligible-user">
            Add a company team member
            <select
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100"
              id="eligible-user"
              value={selectedUser}
              onChange={(event) => setSelectedUser(event.target.value)}
            >
              <option value="">Select an eligible user</option>
              {eligible.map((person) => <option value={person._id} key={person._id}>{person.fullName} · {person.role.replaceAll('_', ' ')}</option>)}
            </select>
          </label>
          <button className="inline-flex min-h-11 items-center justify-center gap-2 self-end rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50" type="submit" disabled={!selectedUser || busy}>
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
            Assign member
          </button>
        </form>
      )}

      <section className="space-y-3">
        <div>
          <h3 className="font-semibold text-slate-900">Assigned team</h3>
          <p className="mt-1 text-sm text-slate-500">{team?.members?.length || 0} assigned member{team?.members?.length === 1 ? '' : 's'}</p>
        </div>
        {team?.members?.length
          ? team.members.map((person) => (
            <PersonCard
              key={person._id}
              person={person}
              removable={canManage}
              onRemove={removeMember}
              removing={removingId === person._id}
            />
          ))
          : <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">No additional team members are assigned yet.</div>}
      </section>
    </div>
  )
}

export default function ProjectDetailsPage() {
  const { projectId } = useParams()
  const user = useSelector((state) => state.auth.user)
  const location = useLocation()
  const navigate = useNavigate()
  const [projectResult, setProjectResult] = useState(null)
  const [activeTab, setActiveTab] = useState('overview')
  const [projectError, setProjectError] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(location.state?.notice || '')
  const [progressValue, setProgressValue] = useState('')
  const [progressBusy, setProgressBusy] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const canEdit = hasPermission(user?.role, 'projects:update')
  const canDelete = hasPermission(user?.role, 'projects:delete')
  const canManageTeam = hasPermission(user?.role, 'projects:team:manage')

  useEffect(() => {
    const controller = new AbortController()
    projectApi.get(projectId, controller.signal)
      .then((result) => {
        setProjectResult({ id: projectId, data: result })
        setProgressValue(String(result.progress ?? 0))
        setProjectError(null)
      })
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') {
          setProjectError({
            id: projectId,
            message: requestError.response?.data?.message || 'Project details could not be loaded.',
          })
        }
      })
    return () => controller.abort()
  }, [projectId])

  const project = projectResult?.id === projectId ? projectResult.data : null
  const loadError = projectError?.id === projectId ? projectError.message : ''
  const loading = !project && !loadError

  async function updateProgress(event) {
    event.preventDefault()
    const value = Number(progressValue)
    if (!Number.isInteger(value) || value < 0 || value > 100) {
      setError('Progress must be a whole number between 0 and 100.')
      return
    }
    setProgressBusy(true)
    setError('')
    setNotice('')
    try {
      const updated = await projectApi.updateProgress(projectId, value)
      setProjectResult({ id: projectId, data: updated })
      setProgressValue(String(updated.progress))
      setNotice('Project progress updated.')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Progress could not be updated.')
    } finally {
      setProgressBusy(false)
    }
  }

  async function deleteProject() {
    setDeleteBusy(true)
    setError('')
    try {
      await projectApi.remove(projectId)
      navigate('/projects', { replace: true, state: { notice: 'Project deleted.' } })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Project could not be deleted.')
      setDeleteOpen(false)
    } finally {
      setDeleteBusy(false)
    }
  }

  if (loading) {
    return <div className="animate-pulse space-y-5" aria-label="Loading project details">
      <div className="h-7 w-48 rounded bg-slate-200" />
      <div className="h-36 rounded-xl bg-white" />
      <div className="h-64 rounded-xl bg-white" />
    </div>
  }
  if (loadError && !project) {
    return <div className="space-y-4">
      <Link to="/projects" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-800"><ArrowLeft className="size-4" /> Projects</Link>
      <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{loadError}</p>
    </div>
  }
  if (!project) return null

  const manager = typeof project.projectManagerId === 'object' ? project.projectManagerId : null
  const creator = typeof project.createdBy === 'object' ? project.createdBy : null

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <nav className="text-sm text-slate-500" aria-label="Breadcrumb">
        <ol className="flex items-center gap-2">
          <li><Link className="hover:text-slate-800" to="/overview">Home</Link></li>
          <li aria-hidden="true">/</li>
          <li><Link className="hover:text-slate-800" to="/projects">Projects</Link></li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="max-w-56 truncate font-medium text-slate-800">{project.projectName}</li>
        </ol>
      </nav>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={project.status} />
              <PriorityBadge priority={project.priority} />
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{projectTypeLabels[project.projectType] || project.projectType}</span>
            </div>
            <h1 className="mt-4 break-words text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{project.projectName}</h1>
            <p className="mt-1 text-sm font-medium uppercase tracking-wide text-slate-500">{project.projectCode}</p>
            <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-6 text-slate-600">{project.description}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canEdit && <Link className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50" to={`/projects/${projectId}/edit`}>Edit project</Link>}
            {canDelete && <button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50" type="button" onClick={() => setDeleteOpen(true)}><Trash2 className="size-4" /> Delete</button>}
          </div>
        </div>
        <div className="mt-6 max-w-2xl">
          <ProjectProgress value={project.progress} />
          {canEdit && (
            <form className="mt-4 flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4" onSubmit={updateProgress}>
              <label className="text-sm font-medium text-slate-700" htmlFor="project-progress">Update progress (%)</label>
              <input className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" id="project-progress" type="number" min="0" max="100" step="1" value={progressValue} onChange={(event) => setProgressValue(event.target.value)} />
              <button className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50" type="submit" disabled={progressBusy}>
                {progressBusy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Save progress
              </button>
            </form>
          )}
        </div>
      </section>

      {notice && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">{notice}</p>}
      {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{error}</p>}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto border-b border-slate-200">
          <nav className="flex min-w-max gap-1 px-3 pt-2" aria-label="Project sections">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                className={`inline-flex items-center gap-2 rounded-t-lg border-b-2 px-3 py-3 text-sm font-semibold transition ${activeTab === id ? 'border-orange-500 text-orange-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                type="button"
                key={id}
                onClick={() => setActiveTab(id)}
                aria-current={activeTab === id ? 'page' : undefined}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-4 sm:p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-950">Project overview</h2>
                <p className="mt-1 text-sm text-slate-500">Key delivery, financial, and client information.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <InfoCard label="Project budget" value={formatCurrency(project.budget)} icon={CircleDollarSign} />
                <InfoCard label="Contract amount" value={formatCurrency(project.contractAmount)} icon={CircleDollarSign} />
                <InfoCard label="Start date" value={formatDate(project.startDate)} icon={CalendarDays} />
                <InfoCard label="Expected completion" value={formatDate(project.expectedEndDate)} icon={CalendarDays} />
                <InfoCard label="Project manager" value={manager?.fullName || 'Unassigned'} icon={Users} />
                <InfoCard label="Manager email" value={manager?.email} icon={ContactRound} />
                <InfoCard label="Project location" value={project.location} icon={MapPin} />
                <InfoCard label="Client" value={project.clientName} icon={ContactRound} />
                <InfoCard label="Client phone" value={project.clientPhone} icon={ContactRound} />
                <InfoCard label="Client email" value={project.clientEmail} icon={ContactRound} />
                <InfoCard label="Actual completion" value={formatDate(project.actualEndDate)} icon={CalendarDays} />
              </div>
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-slate-900">Project address</h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-600">{project.address || 'No address provided.'}</p>
                </div>
                <div className="rounded-xl border border-slate-200 p-4">
                  <h3 className="font-semibold text-slate-900">Record information</h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Created</dt><dd className="text-right font-medium text-slate-700">{formatDate(project.createdAt)}{creator?.fullName ? ` by ${creator.fullName}` : ''}</dd></div>
                    <div className="flex justify-between gap-4"><dt className="text-slate-500">Last updated</dt><dd className="text-right font-medium text-slate-700">{formatDate(project.updatedAt)}</dd></div>
                  </dl>
                </div>
              </div>
            </div>
          )}
          {activeTab === 'team' && <TeamPanel key={projectId} projectId={projectId} manager={manager} canManage={canManageTeam} />}
          {!['overview', 'team'].includes(activeTab) && (
            <div className="py-14 text-center">
              <FileClock className="mx-auto size-9 text-slate-300" />
              <h2 className="mt-4 font-semibold text-slate-900">{tabs.find((tab) => tab.id === activeTab)?.label} is coming in a future phase</h2>
              <p className="mt-2 text-sm text-slate-500">This project section is not part of the current project-management release.</p>
            </div>
          )}
        </div>
      </section>

      {deleteOpen && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4" role="presentation">
          <section className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="delete-project-title">
            <h2 className="text-lg font-bold text-slate-950" id="delete-project-title">Delete {project.projectName}?</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">This action cannot be undone. Projects with linked tasks or expenses cannot be deleted.</p>
            <div className="mt-6 flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" type="button" onClick={() => setDeleteOpen(false)} disabled={deleteBusy}>Cancel</button>
              <button className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60" type="button" onClick={deleteProject} disabled={deleteBusy}>
                {deleteBusy && <LoaderCircle className="size-4 animate-spin" />} Delete project
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}
