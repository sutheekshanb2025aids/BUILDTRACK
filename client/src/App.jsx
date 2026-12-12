import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth, RequireGuest, RequirePermission } from './components/RequireAuth'
import AppLayout from './layouts/AppLayout'
import ChangePasswordPage from './pages/ChangePasswordPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import LoginPage from './pages/LoginPage'
import OverviewPage from './pages/OverviewPage'
import ModulePlaceholderPage from './pages/ModulePlaceholderPage'
import ProjectDetailsPage from './pages/ProjectDetailsPage'
import ProjectFormPage from './pages/ProjectFormPage'
import ProjectsPage from './pages/ProjectsPage'
import RegisterPage from './pages/RegisterPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import { initializeSession } from './store/authSlice'

const modules = [
  { path: 'tasks', permission: 'tasks:read' },
  { path: 'workers', permission: 'workers:read' },
  { path: 'inventory', permission: 'materials:read' },
  { path: 'suppliers' },
  { path: 'purchase-orders' },
  { path: 'expenses', permission: 'expenses:read' },
  { path: 'progress-reports' },
  { path: 'issues' },
  { path: 'analytics' },
  { path: 'notifications' },
  { path: 'settings' },
]

function App() {
  const dispatch = useDispatch()

  useEffect(() => {
    dispatch(initializeSession())
  }, [dispatch])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<RequireGuest><LoginPage /></RequireGuest>} />
        <Route path="/register" element={<RequireGuest><RegisterPage /></RequireGuest>} />
        <Route path="/forgot-password" element={<RequireGuest><ForgotPasswordPage /></RequireGuest>} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
          <Route path="/" element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/settings/security" element={<ChangePasswordPage />} />
          <Route path="/projects" element={<RequirePermission permission="projects:read"><ProjectsPage /></RequirePermission>} />
          <Route path="/projects/new" element={<RequirePermission permission="projects:create"><ProjectFormPage mode="create" /></RequirePermission>} />
          <Route path="/projects/:projectId/edit" element={<RequirePermission permission="projects:update"><ProjectFormPage mode="edit" /></RequirePermission>} />
          <Route path="/projects/:projectId" element={<RequirePermission permission="projects:read"><ProjectDetailsPage /></RequirePermission>} />
          {modules.map(({ path, permission }) => (
            <Route
              key={path}
              path={`/${path}`}
              element={
                permission
                  ? <RequirePermission permission={permission}><ModulePlaceholderPage module={path} /></RequirePermission>
                  : <ModulePlaceholderPage module={path} />
              }
            />
          ))}
        </Route>
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
