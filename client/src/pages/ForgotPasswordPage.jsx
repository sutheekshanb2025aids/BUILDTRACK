import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import AuthCard from '../components/AuthCard'
import { requestPasswordReset } from '../store/authSlice'

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100'

export default function ForgotPasswordPage() {
  const dispatch = useDispatch()
  const error = useSelector((state) => state.auth.error)
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    try {
      const result = await dispatch(requestPasswordReset({ email })).unwrap()
      setMessage(result.message)
    } catch {
      setMessage('')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Reset your password" description="Enter your account email. If it matches an active account, we’ll send reset instructions.">
      <form className="space-y-5" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium text-slate-700" htmlFor="email">
          Email address
          <input className={inputClass} id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        {message && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</p>}
        <button className="w-full rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60" type="submit" disabled={submitting}>
          {submitting ? 'Sending…' : 'Send reset instructions'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm"><Link className="font-medium text-orange-700" to="/login">Return to sign in</Link></p>
    </AuthCard>
  )
}
