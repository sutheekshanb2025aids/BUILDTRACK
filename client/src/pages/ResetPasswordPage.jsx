import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AuthCard from '../components/AuthCard'
import { clearSession, resetPassword } from '../store/authSlice'

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100'

export default function ResetPasswordPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const error = useSelector((state) => state.auth.error)
  const [values, setValues] = useState({ newPassword: '', confirmPassword: '' })
  const [validationError, setValidationError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setValidationError('')
    if (!token) {
      setValidationError('This reset link is incomplete. Request a new one.')
      return
    }
    if (values.newPassword !== values.confirmPassword) {
      setValidationError('The passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await dispatch(resetPassword({ token, newPassword: values.newPassword })).unwrap()
      dispatch(clearSession())
      navigate('/login', { replace: true, state: { notice: 'Password reset. Sign in with your new password.' } })
    } catch {
      // The rejected thunk stores the API message in Redux.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthCard title="Choose a new password" description="Reset links can only be used once and expire after a short time.">
      <form className="space-y-5" onSubmit={handleSubmit}>
        <label className="block text-sm font-medium text-slate-700" htmlFor="new-password">
          New password
          <input className={inputClass} id="new-password" type="password" autoComplete="new-password" required minLength={10} value={values.newPassword} onChange={(event) => setValues({ ...values, newPassword: event.target.value })} />
        </label>
        <label className="block text-sm font-medium text-slate-700" htmlFor="confirm-password">
          Confirm password
          <input className={inputClass} id="confirm-password" type="password" autoComplete="new-password" required minLength={10} value={values.confirmPassword} onChange={(event) => setValues({ ...values, confirmPassword: event.target.value })} />
        </label>
        {(validationError || error) && <p className="text-sm text-red-700" role="alert">{validationError || error}</p>}
        <button className="w-full rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60" type="submit" disabled={submitting}>
          {submitting ? 'Resetting…' : 'Reset password'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm"><Link className="font-medium text-orange-700" to="/forgot-password">Request another reset link</Link></p>
    </AuthCard>
  )
}
