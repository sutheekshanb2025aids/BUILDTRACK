import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import AuthCard from '../components/AuthCard'
import { login } from '../store/authSlice'

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100'

export default function LoginPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const location = useLocation()
  const error = useSelector((state) => state.auth.error)
  const [values, setValues] = useState({ email: '', password: '' })
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    try {
      await dispatch(login(values)).unwrap()
      navigate(location.state?.from?.pathname || '/overview', { replace: true })
    } catch {
      // The rejected thunk stores the API message in Redux.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard
      title="Welcome back"
      description="Sign in to securely manage your construction operations."
      footer={<>New to BuildTrack? <Link className="font-semibold text-orange-700 hover:text-orange-800" to="/register">Create a company account</Link></>}
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        {location.state?.notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{location.state.notice}</p>}
        <label className="block text-sm font-medium text-slate-700" htmlFor="email">
          Email address
          <input
            className={inputClass}
            id="email"
            type="email"
            autoComplete="email"
            required
            value={values.email}
            onChange={(event) => setValues({ ...values, email: event.target.value })}
          />
        </label>
        <label className="block text-sm font-medium text-slate-700" htmlFor="password">
          Password
          <input
            className={inputClass}
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={values.password}
            onChange={(event) => setValues({ ...values, password: event.target.value })}
          />
        </label>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <div className="text-right">
          <Link className="text-sm font-medium text-orange-700 hover:text-orange-800" to="/forgot-password">Forgot password?</Link>
        </div>
        <button className="w-full rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={submitting}>
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthCard>
  )
}
