const rolePermissions = {
  SUPER_ADMIN: ['platform:companies:read', 'platform:companies:update', 'platform:users:manage'],
  COMPANY_ADMIN: [
    'company:read', 'company:update',
    'users:create', 'users:read', 'users:update', 'users:delete',
    'projects:create', 'projects:read', 'projects:update', 'projects:delete', 'projects:team:manage',
    'workers:create', 'workers:read', 'workers:update', 'workers:delete',
    'materials:create', 'materials:read', 'materials:update', 'materials:delete',
    'expenses:create', 'expenses:read', 'expenses:update', 'expenses:delete',
    'tasks:create', 'tasks:read', 'tasks:update', 'tasks:delete',
  ],
  PROJECT_MANAGER: [
    'company:read', 'projects:create', 'projects:read', 'projects:update', 'projects:team:manage',
    'tasks:create', 'tasks:read', 'tasks:update', 'tasks:delete',
    'workers:read', 'materials:read', 'expenses:read',
  ],
  SITE_ENGINEER: [
    'company:read', 'projects:read', 'tasks:read', 'tasks:update',
    'workers:read', 'materials:read',
  ],
  ACCOUNTANT: ['company:read', 'projects:read', 'expenses:create', 'expenses:read', 'expenses:update', 'expenses:delete'],
  WORKER: ['projects:read', 'tasks:read', 'tasks:update'],
}

export function hasPermission(role, permission) {
  return rolePermissions[role]?.includes(permission) || false
}
