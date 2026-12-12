export const projectStatusLabels = {
  planning: 'Planning',
  active: 'Active',
  'on-hold': 'On Hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const projectTypeLabels = {
  residential: 'Residential',
  commercial: 'Commercial',
  industrial: 'Industrial',
  infrastructure: 'Infrastructure',
  renovation: 'Renovation',
  other: 'Other',
}

export const projectPriorityLabels = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
}

export function progressStatus(progress = 0) {
  if (progress === 100) return 'Completed'
  if (progress >= 75) return 'Near Completion'
  if (progress >= 50) return 'Halfway'
  if (progress >= 25) return 'In Progress'
  return 'Just Started'
}

export function formatDate(value) {
  if (!value) return '—'
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(value))
}

export function formatCurrency(value) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

export function projectManagerId(project) {
  const manager = project?.projectManagerId
  return typeof manager === 'object' && manager !== null ? manager._id : manager
}
