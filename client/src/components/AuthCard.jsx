import { Link } from 'react-router-dom'

export default function AuthCard({ title, description, children, footer }) {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <Link to="/login" className="mb-8 inline-flex items-center gap-3 text-slate-900">
          <span className="grid size-10 place-items-center rounded-lg bg-orange-500 font-bold text-white">BT</span>
          <span className="font-bold tracking-tight">BUILDTRACK</span>
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">{footer}</div>}
      </section>
    </main>
  )
}
