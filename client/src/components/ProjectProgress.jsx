import { progressStatus } from '../utils/projectDisplay'

export default function ProjectProgress({ value = 0, compact = false }) {
  const progress = Math.min(100, Math.max(0, Number(value) || 0))

  return (
    <div className={compact ? 'min-w-32' : 'w-full'}>
      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
        <span className="font-semibold text-slate-800">{progress}%</span>
        <span className="text-slate-500">{progressStatus(progress)}</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Project progress: ${progress}%`}
      >
        <div
          className={`h-full rounded-full transition-all ${progress === 100 ? 'bg-emerald-500' : 'bg-orange-500'}`}
          style={{ width: `${progress}%` }}
        />
      </div>
    </div>
  )
}
