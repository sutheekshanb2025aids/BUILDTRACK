import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Eye, EyeOff, LoaderCircle, Save, X } from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { projectApi } from '../services/projectApi'
import { projectManagerId, projectPriorityLabels, projectStatusLabels, projectTypeLabels } from '../utils/projectDisplay'

const initialForm = {
  projectName: '',
  projectCode: '',
  description: '',
  clientName: '',
  clientEmail: '',
  clientPhone: '',
  location: '',
  address: '',
  projectType: 'residential',
  contractAmount: '',
  budget: '',
  startDate: '',
  expectedEndDate: '',
  actualEndDate: '',
  projectManagerId: '',
  priority: 'medium',
  status: 'planning',
  progress: 0,
}

const initialManagerForm = {
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
}

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50 disabled:text-slate-500'
const labelClass = 'block text-sm font-medium text-slate-700'
const editableForManager = new Set([
  'projectName',
  'description',
  'location',
  'address',
  'startDate',
  'expectedEndDate',
  'actualEndDate',
  'budget',
  'status',
  'priority',
  'progress',
])

function dateInput(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : ''
}

function Field({
  name,
  label,
  type = 'text',
  value,
  onChange,
  required = false,
  disabled = false,
  min,
  max,
  step,
  minLength,
  maxLength,
  pattern,
  placeholder,
}) {
  return (
    <label className={labelClass} htmlFor={name}>
      {label}{required && <span className="text-rose-600"> *</span>}
      <input
        className={inputClass}
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        required={required}
        disabled={disabled}
        min={min}
        max={max}
        step={step}
        minLength={minLength}
        maxLength={maxLength}
        pattern={pattern}
        placeholder={placeholder}
      />
    </label>
  )
}

function SelectField({ name, label, value, onChange, options, required = false, disabled = false, placeholder }) {
  return (
    <label className={labelClass} htmlFor={name}>
      {label}{required && <span className="text-rose-600"> *</span>}
      <select className={inputClass} id={name} name={name} value={value} onChange={onChange} required={required} disabled={disabled}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map(([optionValue, optionLabel]) => <option value={optionValue} key={optionValue}>{optionLabel}</option>)}
      </select>
    </label>
  )
}

export default function ProjectFormPage({ mode }) {
  const isEditing = mode === 'edit'
  const { projectId } = useParams()
  const user = useSelector((state) => state.auth.user)
  const navigate = useNavigate()
  const isCompanyAdmin = user?.role === 'COMPANY_ADMIN'
  const isProjectManager = user?.role === 'PROJECT_MANAGER'
  const [values, setValues] = useState(initialForm)
  const [managers, setManagers] = useState(null)
  const managerOptions = managers || []
  const managersLoaded = managers !== null
  const [managerLoading, setManagerLoading] = useState(isCompanyAdmin)
  const [managerLoadError, setManagerLoadError] = useState('')
  const [showManagerForm, setShowManagerForm] = useState(false)
  const [managerForm, setManagerForm] = useState(initialManagerForm)
  const [showManagerPassword, setShowManagerPassword] = useState(false)
  const [showManagerPasswordConfirmation, setShowManagerPasswordConfirmation] = useState(false)
  const [creatingManager, setCreatingManager] = useState(false)
  const [managerError, setManagerError] = useState('')
  const [managerNotice, setManagerNotice] = useState('')
  const [loadedProject, setLoadedProject] = useState(null)
  const [loading, setLoading] = useState(isEditing)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')

  const loadManagers = useCallback(async (signal) => {
    try {
      const result = await projectApi.managers(signal)
      setManagers(result)
      setManagerLoadError('')
      return result
    } catch (requestError) {
      if (requestError.code !== 'ERR_CANCELED') {
        setManagerLoadError(requestError.response?.data?.message || 'Project managers could not be loaded.')
      }
      return null
    } finally {
      if (!signal?.aborted) setManagerLoading(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    if (!isEditing) return () => controller.abort()

    projectApi.get(projectId, controller.signal)
      .then((project) => {
        setLoadedProject(project)
        setValues({
          ...initialForm,
          ...project,
          projectManagerId: projectManagerId(project) || '',
          startDate: dateInput(project.startDate),
          expectedEndDate: dateInput(project.expectedEndDate),
          actualEndDate: dateInput(project.actualEndDate),
        })
        setLoadError('')
      })
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') {
          setLoadError(requestError.response?.data?.message || 'Project form data could not be loaded.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [isEditing, projectId])

  useEffect(() => {
    if (!isCompanyAdmin) return undefined
    const controller = new AbortController()
    projectApi.managers(controller.signal)
      .then((result) => {
        setManagers(result)
        setManagerLoadError('')
      })
      .catch((requestError) => {
        if (requestError.code !== 'ERR_CANCELED') {
          setManagerLoadError(requestError.response?.data?.message || 'Project managers could not be loaded.')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setManagerLoading(false)
      })
    return () => controller.abort()
  }, [isCompanyAdmin])

  useEffect(() => {
    if (!showManagerForm) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape' && !creatingManager) setShowManagerForm(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [creatingManager, showManagerForm])

  const lockedFields = useMemo(() => (
    isEditing && isProjectManager
      ? new Set(Object.keys(initialForm).filter((field) => !editableForManager.has(field)))
      : new Set()
  ), [isEditing, isProjectManager])

  function change(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setError('')
    setFieldError('')
  }

  async function createProjectManager(event) {
    event.preventDefault()
    setManagerError('')
    if (managerForm.password !== managerForm.confirmPassword) {
      setManagerError('Password and confirmation do not match.')
      return
    }
    setCreatingManager(true)
    let manager
    try {
      manager = await projectApi.createManager({
        fullName: managerForm.fullName.trim(),
        email: managerForm.email.trim(),
        phone: managerForm.phone.trim(),
        password: managerForm.password,
        confirmPassword: managerForm.confirmPassword,
      })
    } catch (requestError) {
      setManagerError(requestError.response?.data?.message || 'Project manager account could not be created.')
      setCreatingManager(false)
      return
    }

    setManagers((current) => [
      ...(current || []).filter((item) => item._id !== manager._id),
      manager,
    ].sort((left, right) => left.fullName.localeCompare(right.fullName)))
    setValues((current) => ({ ...current, projectManagerId: manager._id }))
    setManagerForm(initialManagerForm)
    setShowManagerForm(false)
    setShowManagerPassword(false)
    setShowManagerPasswordConfirmation(false)
    setManagerNotice('Project manager created and selected. Share the initial password through a secure channel.')
    setCreatingManager(false)

    setManagerLoading(true)
    setManagerLoadError('')
    const refreshedManagers = await loadManagers()
    if (refreshedManagers) {
      setManagers(() => {
        const byId = new Map(refreshedManagers.map((item) => [item._id, item]))
        byId.set(manager._id, manager)
        return [...byId.values()].sort((left, right) => left.fullName.localeCompare(right.fullName))
      })
    }
  }

  function retryManagers() {
    setManagerLoading(true)
    setManagerLoadError('')
    loadManagers()
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setFieldError('')

    if (values.startDate && values.expectedEndDate && values.expectedEndDate < values.startDate) {
      setFieldError('Expected completion date must be on or after the project start date.')
      return
    }
    if (!isProjectManager && !values.projectManagerId) {
      setFieldError('Select an active project manager from your company.')
      return
    }

    const payload = {
      projectName: values.projectName,
      projectCode: values.projectCode,
      description: values.description,
      clientName: values.clientName,
      clientEmail: values.clientEmail,
      clientPhone: values.clientPhone,
      location: values.location,
      address: values.address,
      projectType: values.projectType,
      contractAmount: Number(values.contractAmount),
      budget: Number(values.budget),
      startDate: values.startDate,
      expectedEndDate: values.expectedEndDate,
      priority: values.priority,
      status: values.status,
      progress: Number(values.progress),
    }
    if (values.actualEndDate) payload.actualEndDate = values.actualEndDate
    if (!isEditing && isCompanyAdmin) payload.projectManagerId = values.projectManagerId
    if (isEditing && isCompanyAdmin && values.projectManagerId !== projectManagerId(loadedProject)) {
      payload.projectManagerId = values.projectManagerId
    }
    if (isEditing && isProjectManager) {
      for (const key of Object.keys(payload)) {
        if (!editableForManager.has(key)) delete payload[key]
      }
    }

    setSaving(true)
    try {
      const result = isEditing
        ? await projectApi.update(projectId, payload)
        : await projectApi.create(payload)
      navigate(`/projects/${result._id}`, {
        replace: true,
        state: { notice: isEditing ? 'Project changes saved.' : 'Project created successfully.' },
      })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Project could not be saved. Check the details and try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="animate-pulse space-y-4" aria-label="Loading project form">
      <div className="h-7 w-56 rounded bg-slate-200" />
      <div className="h-72 rounded-xl bg-white" />
    </div>
  }
  if (loadError) {
    return <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800" role="alert">{loadError}</div>
  }

  function fieldDisabled(field) {
    return lockedFields.has(field)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <nav className="mb-4 text-sm text-slate-500" aria-label="Breadcrumb">
          <ol className="flex items-center gap-2">
            <li><Link className="hover:text-slate-800" to="/overview">Home</Link></li>
            <li aria-hidden="true">/</li>
            <li><Link className="hover:text-slate-800" to="/projects">Projects</Link></li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-medium text-slate-800">{isEditing ? 'Edit project' : 'Create project'}</li>
          </ol>
        </nav>
        <Link to={isEditing ? `/projects/${projectId}` : '/projects'} className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 hover:text-slate-800">
          <ArrowLeft className="size-4" /> {isEditing ? 'Back to project' : 'Back to projects'}
        </Link>
        <p className="mt-5 text-sm font-medium text-orange-600">Project management</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{isEditing ? 'Edit project' : 'Create a project'}</h1>
        <p className="mt-1 text-sm text-slate-500">{isEditing ? 'Update project details. Changes are recorded in the project audit log.' : 'Set up the project, client, schedule, and delivery ownership.'}</p>
      </div>

      {managerNotice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
          {managerNotice}
        </p>
      )}

      {!isEditing && isCompanyAdmin && managersLoaded && managerOptions.length === 0 && !managerLoadError && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5" aria-labelledby="no-project-managers-heading">
          <h2 className="font-semibold text-amber-950" id="no-project-managers-heading">No active project managers</h2>
          <p className="mt-1 text-sm text-amber-900">
            Add an active Project Manager account to your company, then select that account from the dropdown.
          </p>
          <button
            className="mt-4 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            type="button"
            onClick={() => {
              setManagerError('')
              setShowManagerForm(true)
            }}
          >
            Add a project manager
          </button>
        </section>
      )}

      <form className="space-y-6" onSubmit={submit}>
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-base font-semibold text-slate-950">Project information</h2>
          <p className="mt-1 text-sm text-slate-500">The project code must be unique within your company.</p>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field name="projectName" label="Project name" value={values.projectName} onChange={change} required disabled={fieldDisabled('projectName')} />
            <Field name="projectCode" label="Project code" value={values.projectCode} onChange={change} required disabled={fieldDisabled('projectCode')} placeholder="e.g. BT-2026-001" />
            <SelectField name="projectType" label="Project type" value={values.projectType} onChange={change} options={Object.entries(projectTypeLabels)} required disabled={fieldDisabled('projectType')} />
            <SelectField name="priority" label="Priority" value={values.priority} onChange={change} options={Object.entries(projectPriorityLabels)} required disabled={fieldDisabled('priority')} />
            <SelectField name="status" label="Project status" value={values.status} onChange={change} options={Object.entries(projectStatusLabels)} required disabled={fieldDisabled('status')} />
            <Field name="location" label="Project location" value={values.location} onChange={change} required disabled={fieldDisabled('location')} />
            <div className="md:col-span-2">
              <Field name="address" label="Project address" value={values.address} onChange={change} required disabled={fieldDisabled('address')} />
            </div>
            <label className={labelClass} htmlFor="description">
              Project description <span className="text-rose-600">*</span>
              <textarea className={`${inputClass} min-h-28 resize-y`} id="description" name="description" value={values.description} onChange={change} required maxLength={5000} disabled={fieldDisabled('description')} />
            </label>
            {isCompanyAdmin ? (
              <SelectField
                name="projectManagerId"
                label="Project manager"
                value={values.projectManagerId}
                onChange={change}
                options={[
                  ...(loadedProject?.projectManagerId && !managerOptions.some((manager) => manager._id === projectManagerId(loadedProject))
                    ? [[projectManagerId(loadedProject), `${typeof loadedProject.projectManagerId === 'object' ? loadedProject.projectManagerId.fullName : 'Current manager'} (current)`]]
                    : []),
                  ...managerOptions.map((manager) => [manager._id, `${manager.fullName} — ${manager.email}`]),
                ]}
                required
                disabled={fieldDisabled('projectManagerId') || managerLoading || Boolean(managerLoadError)}
                placeholder={managerLoading ? 'Loading project managers…' : 'Select an active project manager'}
              />
            ) : (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm font-medium text-slate-700">Project manager</p>
                <p className="mt-1 text-sm text-slate-600">{isEditing ? loadedProject?.projectManagerId?.fullName : 'You will be assigned as the project manager.'}</p>
              </div>
            )}
            {isCompanyAdmin && managerLoading && (
              <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
                <LoaderCircle className="size-4 animate-spin" /> Loading active project managers…
              </p>
            )}
            {isCompanyAdmin && managerLoadError && (
              <div className="flex flex-wrap items-center gap-3 text-sm" role="alert">
                <span className="text-rose-700">{managerLoadError}</span>
                <button
                  className="font-semibold text-orange-700 underline underline-offset-2"
                  type="button"
                  onClick={retryManagers}
                  disabled={managerLoading}
                >
                  Retry
                </button>
              </div>
            )}
            {isCompanyAdmin && !managerLoading && !managerLoadError && managersLoaded && managerOptions.length > 0 && (
              <button
                className="text-left text-sm font-medium text-orange-700 hover:text-orange-800"
                type="button"
                onClick={() => {
                  setManagerError('')
                  setShowManagerForm(true)
                }}
              >
                Add another project manager
              </button>
            )}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-base font-semibold text-slate-950">Client information</h2>
          <p className="mt-1 text-sm text-slate-500">Provide the primary client contact for this project.</p>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field name="clientName" label="Client name" value={values.clientName} onChange={change} required disabled={fieldDisabled('clientName')} />
            <Field name="clientEmail" label="Client email" type="email" value={values.clientEmail} onChange={change} required disabled={fieldDisabled('clientEmail')} />
            <Field name="clientPhone" label="Client phone" type="tel" value={values.clientPhone} onChange={change} required disabled={fieldDisabled('clientPhone')} pattern="\\+?[0-9(). -]{7,40}" />
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-base font-semibold text-slate-950">Schedule and budget</h2>
          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
            <Field name="contractAmount" label="Contract amount" type="number" value={values.contractAmount} onChange={change} required min="0" step="0.01" disabled={fieldDisabled('contractAmount')} />
            <Field name="budget" label="Project budget" type="number" value={values.budget} onChange={change} required min="0" step="0.01" disabled={fieldDisabled('budget')} />
            <Field name="startDate" label="Start date" type="date" value={values.startDate} onChange={change} required disabled={fieldDisabled('startDate')} />
            <Field name="expectedEndDate" label="Expected completion date" type="date" value={values.expectedEndDate} onChange={change} required disabled={fieldDisabled('expectedEndDate')} />
            {isEditing && <Field name="actualEndDate" label="Actual completion date" type="date" value={values.actualEndDate} onChange={change} disabled={fieldDisabled('actualEndDate')} />}
            <Field name="progress" label="Progress (%)" type="number" value={values.progress} onChange={change} required min="0" max="100" step="1" disabled={fieldDisabled('progress')} />
          </div>
          <p className="mt-3 text-xs text-slate-500">Progress is independent of project status; reaching 100% will not change the status automatically.</p>
        </section>

        {(fieldError || error) && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">{fieldError || error}</p>}

        <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
          <Link className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50" to={isEditing ? `/projects/${projectId}` : '/projects'}>Cancel</Link>
          <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={saving}>
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {saving ? 'Saving…' : isEditing ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </form>

      {showManagerForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !creatingManager) setShowManagerForm(false)
          }}
        >
          <section
            aria-labelledby="add-project-manager-title"
            aria-modal="true"
            className="my-auto w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl sm:p-7"
            role="dialog"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-orange-600">Company team</p>
                <h2 className="mt-1 text-xl font-bold text-slate-950" id="add-project-manager-title">Add Project Manager</h2>
                <p className="mt-1 text-sm text-slate-500">The account will be active and scoped to your company.</p>
              </div>
              <button
                aria-label="Close dialog"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                disabled={creatingManager}
                onClick={() => setShowManagerForm(false)}
                type="button"
              >
                <X className="size-5" />
              </button>
            </div>

            <form className="mt-6 space-y-5" onSubmit={createProjectManager}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field
                  name="newManagerName"
                  label="Full Name"
                  value={managerForm.fullName}
                  onChange={(event) => setManagerForm((current) => ({ ...current, fullName: event.target.value }))}
                  required
                  minLength={2}
                  maxLength={160}
                  disabled={creatingManager}
                />
                <Field
                  name="newManagerEmail"
                  label="Email Address"
                  type="email"
                  value={managerForm.email}
                  onChange={(event) => setManagerForm((current) => ({ ...current, email: event.target.value }))}
                  required
                  maxLength={254}
                  disabled={creatingManager}
                />
                <Field
                  name="newManagerPhone"
                  label="Phone Number"
                  type="tel"
                  value={managerForm.phone}
                  onChange={(event) => setManagerForm((current) => ({ ...current, phone: event.target.value }))}
                  required
                  minLength={7}
                  maxLength={40}
                  pattern="\\+?[0-9(). -]{7,40}"
                  disabled={creatingManager}
                />
                <div>
                  <label className={labelClass} htmlFor="newManagerPassword">Initial Password <span className="text-rose-600">*</span></label>
                  <div className="relative mt-1.5">
                    <input
                      autoComplete="new-password"
                      className={`${inputClass} pr-12`}
                      disabled={creatingManager}
                      id="newManagerPassword"
                      maxLength={128}
                      minLength={10}
                      name="newManagerPassword"
                      onChange={(event) => setManagerForm((current) => ({ ...current, password: event.target.value }))}
                      pattern="(?=.*[A-Z])(?=.*[a-z])(?=.*[0-9])(?=.*[^A-Za-z0-9]).{10,128}"
                      required
                      type={showManagerPassword ? 'text' : 'password'}
                      value={managerForm.password}
                    />
                    <button
                      aria-label={showManagerPassword ? 'Hide initial password' : 'Show initial password'}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-500 hover:text-slate-900"
                      onClick={() => setShowManagerPassword((visible) => !visible)}
                      type="button"
                    >
                      {showManagerPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass} htmlFor="confirmManagerPassword">Confirm Password <span className="text-rose-600">*</span></label>
                  <div className="relative mt-1.5">
                    <input
                      autoComplete="new-password"
                      className={`${inputClass} pr-12`}
                      disabled={creatingManager}
                      id="confirmManagerPassword"
                      maxLength={128}
                      minLength={10}
                      name="confirmManagerPassword"
                      onChange={(event) => setManagerForm((current) => ({ ...current, confirmPassword: event.target.value }))}
                      required
                      type={showManagerPasswordConfirmation ? 'text' : 'password'}
                      value={managerForm.confirmPassword}
                    />
                    <button
                      aria-label={showManagerPasswordConfirmation ? 'Hide password confirmation' : 'Show password confirmation'}
                      className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-500 hover:text-slate-900"
                      onClick={() => setShowManagerPasswordConfirmation((visible) => !visible)}
                      type="button"
                    >
                      {showManagerPasswordConfirmation ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-xs leading-5 text-slate-500">
                Password must be at least 10 characters and include uppercase and lowercase letters, a number, and a symbol.
                Share the initial password through a secure channel.
              </p>
              {managerError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
                  {managerError}
                </p>
              )}
              <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  className="min-h-11 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  disabled={creatingManager}
                  onClick={() => {
                    setShowManagerForm(false)
                    setManagerError('')
                  }}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={creatingManager}
                  type="submit"
                >
                  {creatingManager && <LoaderCircle className="size-4 animate-spin" />}
                  {creatingManager ? 'Creating manager…' : 'Create Manager'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
