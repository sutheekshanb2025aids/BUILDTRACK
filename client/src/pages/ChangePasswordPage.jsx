import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { useNavigate } from 'react-router-dom'
import { clearSession, changePassword } from '../store/authSlice'

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100'

export default function ChangePasswordPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const error = useSelector((state) => state.auth.error)
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [validationError, setValidationError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setValidationError('')
    if (values.newPassword !== values.confirmPassword) {
      setValidationError('The new passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await dispatch(changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      })).unwrap()
      dispatch(clearSession())
      navigate('/login', { replace: true, state: { notice: 'Password changed. Sign in again.' } })
    } catch {
      // The rejected thunk stores the API message in Redux.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="mx-auto max-w-xl">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Change password</h1>
      <p className="mt-2 text-sm text-slate-600">Changing your password signs out active sessions on other devices.</p>
      <form className="mt-7 space-y-5 rounded-xl border border-slate-200 bg-white p-6" onSubmit={handleSubmit}>
        {[
          ['currentPassword', 'Current password', 'current-password'],
          ['newPassword', 'New password', 'new-password'],
          ['confirmPassword', 'Confirm new password', 'new-password'],
        ].map(([name, label, autoComplete]) => (
          <label className="block text-sm font-medium text-slate-700" htmlFor={name} key={name}>
            {label}
            <input className={inputClass} id={name} type="password" autoComplete={autoComplete} required minLength={name === 'currentPassword' ? 1 : 10} value={values[name]} onChange={(event) => setValues({ ...values, [name]: event.target.value })} />
          </label>
        ))}
        {(validationError || error) && <p className="text-sm text-red-700" role="alert">{validationError || error}</p>}
        <button className="rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60" type="submit" disabled={submitting}>
          {submitting ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </section>
  )
}
