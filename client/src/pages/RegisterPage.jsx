import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router-dom'
import AuthCard from '../components/AuthCard'
import { register } from '../store/authSlice'

const inputClass = 'mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100'
const initialValues = {
  companyName: '',
  address: '',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
}

export default function RegisterPage() {
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const error = useSelector((state) => state.auth.error)
  const [values, setValues] = useState(initialValues)
  const [submitting, setSubmitting] = useState(false)
  const [validationError, setValidationError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setValidationError('')
    if (values.password !== values.confirmPassword) {
      setValidationError('The passwords do not match.')
      return
    }
    setSubmitting(true)
    const details = { ...values }
    delete details.confirmPassword
    try {
      await dispatch(register(details)).unwrap()
      navigate('/overview', { replace: true })
    } catch {
      // The rejected thunk stores the API message in Redux.
    } finally {
      setSubmitting(false)
    }
  }

  function field(name, label, type = 'text', autoComplete) {
    return (
      <label className="block text-sm font-medium text-slate-700" htmlFor={name}>
        {label}
        <input
          className={inputClass}
          id={name}
          type={type}
          autoComplete={autoComplete}
          required
          value={values[name]}
          onChange={(event) => setValues({ ...values, [name]: event.target.value })}
        />
      </label>
    )
  }

  return (
    <AuthCard
      title="Set up your company"
      description="Create your secure company workspace and administrator account."
      footer={<>Already registered? <Link className="font-semibold text-orange-700 hover:text-orange-800" to="/login">Sign in</Link></>}
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        {field('companyName', 'Company name')}
        {field('address', 'Company address')}
        {field('fullName', 'Your full name', 'text', 'name')}
        {field('email', 'Work email', 'email', 'email')}
        {field('phone', 'Phone number', 'tel', 'tel')}
        {field('password', 'Password', 'password', 'new-password')}
        {field('confirmPassword', 'Confirm password', 'password', 'new-password')}
        {(validationError || error) && <p className="text-sm text-red-700" role="alert">{validationError || error}</p>}
        <p className="text-xs leading-5 text-slate-500">Use at least 10 characters with uppercase and lowercase letters, a number, and a symbol.</p>
        <button className="w-full rounded-lg bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={submitting}>
          {submitting ? 'Creating workspace…' : 'Create company account'}
        </button>
      </form>
    </AuthCard>
  )
}
