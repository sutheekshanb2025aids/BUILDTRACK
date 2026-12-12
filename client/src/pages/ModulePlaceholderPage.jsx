function titleFromSlug(slug) {
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

export default function ModulePlaceholderPage({ module }) {
  const title = titleFromSlug(module)

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-orange-600">BuildTrack workspace</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-950">{title}</h1>
      </div>
      <section className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="max-w-xl">
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Pending implementation</span>
          <h2 className="mt-4 text-lg font-semibold text-slate-950">{title} is not available yet</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            This route is part of the planned application navigation. Functional data operations will be implemented in later development phases.
          </p>
        </div>
      </section>
    </div>
  )
}
