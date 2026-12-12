import { useEffect, useState } from 'react'
import { Activity, FolderKanban, Users, WalletCards } from 'lucide-react'
import { api } from '../services/api'

const cards = [
  { label: 'Active projects', value: 'Pending', icon: FolderKanban },
  { label: 'Workers', value: 'Pending', icon: Users },
  { label: 'Project expenses', value: 'Pending', icon: WalletCards },
  { label: 'System status', value: 'Starting', icon: Activity },
]

export default function OverviewPage() {
  const [health, setHealth] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/health')
      .then((response) => setHealth(response.data))
      .catch(() => setError('The API is unavailable. Verify that the server is running.'))
  }, [])

  const displayCards = cards.map((card) =>
    card.label === 'System status'
      ? { ...card, value: health?.data?.status === 'healthy' ? 'Healthy' : error ? 'Offline' : 'Checking' }
      : card,
  )

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-orange-600">BuildTrack workspace</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-950">Overview</h1>
        <p className="mt-1 text-sm text-slate-500">BuildTrack company and operations overview</p>
      </div>

      {error && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {displayCards.map(({ label, value, icon: Icon }) => (
          <article key={label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-500">{label}</p>
              <div className="grid size-9 place-items-center rounded-lg bg-slate-100">
                <Icon className="size-5 text-slate-700" />
              </div>
            </div>
            <p className="mt-4 text-xl font-bold text-slate-950">{value}</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="font-semibold text-slate-950">Implementation status</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          Authentication, MongoDB persistence, and project management are available. The remaining operational modules shown in the navigation are planned and are not implemented yet.
        </p>
      </section>
    </div>
  )
}
