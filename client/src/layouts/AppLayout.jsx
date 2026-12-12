import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Bell,
  Boxes,
  ClipboardCheck,
  FolderKanban,
  LayoutDashboard,
  Menu,
  PackageSearch,
  ReceiptText,
  Settings,
  TriangleAlert,
  UserRound,
  Users,
  WalletCards,
  X,
  LogOut,
} from 'lucide-react'
import { hasPermission } from '../config/permissions'
import { logout } from '../store/authSlice'

const navigation = [
  { label: 'Overview', to: '/overview', icon: LayoutDashboard },
  { label: 'Projects', to: '/projects', icon: FolderKanban, permission: 'projects:read' },
  { label: 'Tasks', to: '/tasks', icon: ClipboardCheck, permission: 'tasks:read' },
  { label: 'Workers', to: '/workers', icon: Users, permission: 'workers:read' },
  { label: 'Inventory', to: '/inventory', icon: Boxes, permission: 'materials:read' },
  { label: 'Suppliers', to: '/suppliers', icon: UserRound },
  { label: 'Purchase Orders', to: '/purchase-orders', icon: PackageSearch },
  { label: 'Expenses', to: '/expenses', icon: WalletCards, permission: 'expenses:read' },
  { label: 'Progress Reports', to: '/progress-reports', icon: ReceiptText },
  { label: 'Issues', to: '/issues', icon: TriangleAlert },
  { label: 'Analytics', to: '/analytics', icon: LayoutDashboard },
  { label: 'Notifications', to: '/notifications', icon: Bell },
  { label: 'Settings', to: '/settings', icon: Settings },
]

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const user = useSelector((state) => state.auth.user)
  const visibleNavigation = navigation.filter(({ permission }) => !permission || hasPermission(user?.role, permission))

  async function handleLogout() {
    await dispatch(logout())
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {sidebarOpen && (
        <button
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-lg bg-orange-500 font-bold text-white">BT</div>
            <span className="text-lg font-bold tracking-tight">BUILDTRACK</span>
          </div>
          <button className="lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close menu">
            <X className="size-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNavigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-orange-50 text-orange-700'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="flex items-center gap-3 rounded-lg bg-slate-50 p-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-800 text-sm font-semibold text-white">
              {user?.fullName?.slice(0, 1).toUpperCase() || 'U'}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{user?.fullName || 'BuildTrack user'}</p>
              <p className="truncate text-xs text-slate-500">{user?.role?.replaceAll('_', ' ')}</p>
            </div>
          </div>
          <Link className="mt-3 block rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100" to="/settings/security">
            Change password
          </Link>
          <button className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-100" type="button" onClick={handleLogout}>
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <button
            className="grid size-10 place-items-center rounded-lg border border-slate-200 lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="hidden text-sm text-slate-500 lg:block">Construction operations workspace</div>
          <Link className="grid size-10 place-items-center rounded-full hover:bg-slate-100" to="/notifications" aria-label="Notifications">
            <Bell className="size-5 text-slate-600" />
          </Link>
        </header>

        <main className="p-4 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
