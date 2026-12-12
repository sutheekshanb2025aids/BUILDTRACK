import { useSelector } from 'react-redux'
import { Navigate, useLocation } from 'react-router-dom'
import { hasPermission } from '../config/permissions'

export function RequireAuth({ children }) {
  const status = useSelector((state) => state.auth.status)
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-slate-600" role="status">
        Restoring your secure session…
      </div>
    )
  }
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return children
}

export function RequireGuest({ children }) {
  const status = useSelector((state) => state.auth.status)
  if (status === 'loading') {
    return (
      <div className="grid min-h-screen place-items-center text-sm text-slate-600" role="status">
        Restoring your secure session…
      </div>
    )
  }
  if (status === 'authenticated') return <Navigate to="/overview" replace />
  return children
}

export function RequirePermission({ permission, children }) {
  const role = useSelector((state) => state.auth.user?.role)
  return hasPermission(role, permission)
    ? children
    : <Navigate to="/overview" replace />
}
