# BuildTrack API

Base path: `/api/v1`. JSON success responses use `{ "success": true, "message": "...", "data": ... }`; list responses also contain `meta: { "page", "limit", "total", "totalPages" }`. Errors use `{ "success": false, "message": "...", "data": null }` and may include validation `errors`.

Authenticated routes require `Authorization: Bearer <access-token>`. The refresh token is only sent as an HttpOnly cookie; it is never returned in JSON. Browser mutations require the configured `Origin`.

## Health

| Method and path | Description |
|---|---|
| `GET /health` | Readiness status; 200 when MongoDB is connected, 503 otherwise |

## Authentication

| Method and path | Auth | Description |
|---|---|---|
| `POST /auth/register` | Public, same-origin, rate-limited | Create a company and its first COMPANY_ADMIN |
| `POST /auth/login` | Public, same-origin, rate-limited | Validate credentials; issues access token and refresh cookie |
| `POST /auth/refresh` | Refresh cookie, same-origin, rate-limited | Rotate refresh session and return a new access token |
| `POST /auth/logout` | Refresh cookie, same-origin | Revoke this refresh session and clear cookie |
| `POST /auth/logout-all` | Bearer + same-origin | Revoke all user sessions and increment token version |
| `GET /auth/me` | Bearer | Return current safe user profile |
| `POST /auth/change-password` | Bearer + same-origin | Change password and revoke active sessions |
| `POST /auth/forgot-password` | Public, same-origin, rate-limited | Request a one-time email reset link; response does not reveal account existence |
| `POST /auth/reset-password` | Public, same-origin, rate-limited | Consume reset token and set a new password |

Register body:

```json
{
  "companyName": "Northstar Construction",
  "address": "100 Example Avenue",
  "fullName": "Alex Example",
  "email": "alex@example.test",
  "phone": "+1-555-0100",
  "password": "Strong-Example-1!"
}
```

Login body is `{ "email": "alex@example.test", "password": "Strong-Example-1!" }`. Passwords must be at least 10 characters and contain uppercase, lowercase, numeric, and special characters.

Successful login/register/refresh returns:

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "665000000000000000000001",
      "fullName": "Alex Example",
      "email": "alex@example.test",
      "role": "COMPANY_ADMIN",
      "companyId": "665000000000000000000002",
      "phone": "+1-555-0100",
      "workerId": null
    },
    "accessToken": "<short-lived JWT>",
    "accessTokenExpiresAt": "2026-06-01T12:15:00.000Z"
  }
}
```

The response also sets `buildtrack_refresh` as HttpOnly, SameSite=Strict, path-scoped cookie (Secure in production). Refresh/reset values and password hashes are never returned in JSON.

Rate limits are keyed by client IP: login 10 requests/15 minutes, registration 5/hour, refresh 30/15 minutes, and forgot/reset combined 5/15 minutes.

Password change body:

```json
{ "currentPassword": "Strong-Example-1!", "newPassword": "Different-Example-2!" }
```

Password reset request body is `{ "email": "alex@example.test" }`; reset body is `{ "token": "<one-time token>", "newPassword": "Different-Example-2!" }`.

## Platform administration

Every platform endpoint requires SUPER_ADMIN and is audited. SUPER_ADMIN cannot use tenant CRUD routes.

| Method and path | Permission | Description |
|---|---|---|
| `GET /platform/companies?page=1&limit=20` | `platform:companies:read` | Paginated company directory |
| `GET /platform/companies/:id` | `platform:companies:read` | Company detail |
| `PATCH /platform/companies/:id/status` | `platform:companies:update` | Set status to `active`, `inactive`, or `suspended` |
| `GET /platform/companies/:id/users?page=1&limit=20` | `platform:users:manage` | Safe user directory for a company |

Status body: `{ "status": "suspended" }`. Deactivation increments tenant user token versions and revokes refresh sessions transactionally.

The initial SUPER_ADMIN is created out-of-band with `npm run bootstrap:super-admin --workspace server`; there is no public platform-admin registration route.

## Tenant CRUD endpoints and permissions

All resource endpoints require authentication, an active company account, and the resource permission shown below. `companyId` is derived from the bearer token; if included in a body/query it must match. Query values never authorize access.

| Resource | Required read permission | Write permissions |
|---|---|---|
| `companies` | `company:read` | `company:update` for profile fields only; status changes are platform-only |
| `users` | `users:read` | `users:create`, `users:update`, `users:delete` |
| `projects` | `projects:read` | `projects:create`, `projects:update`, `projects:delete`; team assignment: `projects:team:manage` |
| `workers` | `workers:read` | `workers:create`, `workers:update`, `workers:delete` |
| `materials` | `materials:read` | `materials:create`, `materials:update`, `materials:delete` |
| `expenses` | `expenses:read` | `expenses:create`, `expenses:update`, `expenses:delete` |
| `tasks` | `tasks:read` | `tasks:create`, `tasks:update`, `tasks:delete` |

For each resource, supported operations are `GET /{resource}`, `GET /{resource}/:id`, `POST /{resource}`, `PUT /{resource}/:id`, and `DELETE /{resource}/:id`. Company creation is through `POST /auth/register`; company deletion is intentionally unavailable. User creation takes `password` (never `passwordHash`) and the company/recording user are set from authenticated context.

Common list parameters: `page` (default 1), `limit` (default 20, max 100), `search`, allowlisted `sortBy`, `sortOrder` (`asc`/`desc`), and resource-specific filters `status`, `category`, `role`, `availabilityStatus`, `priority`, `projectId`. Example:

```http
GET /api/v1/projects?page=1&limit=20&search=bridge&status=active&sortBy=startDate&sortOrder=asc
Authorization: Bearer <access-token>
```

## Project management API

Project routes require an authenticated user, the matching role permission, and an active company tenant. Company scope comes from the authenticated session. Project managers, site engineers, and workers are further restricted to projects authorized by their ownership/assignment relationships. `SUPER_ADMIN` does not receive ordinary tenant project access.

| Method and path | Permission | Description |
|---|---|---|
| `GET /projects` | `projects:read` | List authorized projects; supports pagination, search, `status`, `projectType`, `priority`, `projectManagerId`, and `sort` (`newest`, `oldest`, `budget`, `completionDate`) |
| `GET /projects/summary` | `projects:read` | Actual-data dashboard counts and total budget for authorized projects |
| `GET /projects/managers` | `projects:read` | Company project managers usable in project filters/forms, scoped for limited roles |
| `POST /projects/managers` | `users:create` (`COMPANY_ADMIN` only) | Create an active PROJECT_MANAGER for the authenticated company |
| `POST /projects` | `projects:create` | Create a project; company and creator are assigned from authentication |
| `GET /projects/:id` | `projects:read` | Retrieve one authorized project with safe manager/creator summaries |
| `PUT /projects/:id` | `projects:update` | Update validated project fields |
| `PATCH /projects/:id/progress` | `projects:update` | Set progress from 0 to 100 without implicitly changing project status |
| `DELETE /projects/:id` | `projects:delete` | Delete only if no tasks or expenses reference the project |
| `GET /projects/:id/team` | `projects:read` | Return the project manager and assigned active team members |
| `GET /projects/:id/team/eligible` | `projects:read` | List eligible same-company users not already assigned |
| `POST /projects/:id/team` | `projects:team:manage` | Assign an existing eligible user |
| `DELETE /projects/:id/team/:userId` | `projects:team:manage` | Remove an assigned team member |

Project create body:

```json
{
  "projectName": "Riverside Bridge",
  "projectCode": "BR-2026-01",
  "description": "Replacement of the Riverside pedestrian bridge.",
  "clientName": "Riverside Council",
  "clientEmail": "projects@riverside.example",
  "clientPhone": "+1-555-0101",
  "location": "Riverside",
  "address": "100 River Road, Riverside",
  "projectType": "infrastructure",
  "contractAmount": 1450000,
  "budget": 1200000,
  "startDate": "2026-01-15",
  "expectedEndDate": "2026-12-15",
  "projectManagerId": "665000000000000000000003",
  "priority": "high",
  "status": "planning",
  "progress": 0
}
```

Project manager creation body:

```json
{
  "fullName": "Jordan Lee",
  "email": "jordan.lee@example.com",
  "phone": "+1-555-0102",
  "password": "Secure-Initial-Password-9!",
  "confirmPassword": "Secure-Initial-Password-9!"
}
```

The manager endpoint accepts no role or company ID from the caller. It assigns `PROJECT_MANAGER`, `active`, and the authenticated company, hashes the password, rejects mismatched confirmation and duplicate email, and returns safe user details. The create-project form refreshes the active same-company manager list and selects the newly created user's database ID without clearing project fields.

`projectManagerId` may be omitted by a PROJECT_MANAGER, who becomes the manager. Other creators must choose an active same-company PROJECT_MANAGER. Project types are `residential`, `commercial`, `industrial`, `infrastructure`, `renovation`, and `other`; priorities are `low`, `medium`, `high`, and `critical`; statuses are `planning`, `active`, `on-hold`, `completed`, and `cancelled`. Names, code, description, client details, location/address, amounts, dates, type, priority, and status are required. The expected end date must be on or after the start date. Amounts must be finite and nonnegative; progress must be 0–100. Project codes are unique within each company.

Example list query:

```http
GET /api/v1/projects?page=1&limit=12&search=bridge&status=active&projectType=infrastructure&priority=high&sort=completionDate&sortOrder=asc
Authorization: Bearer <access-token>
```

Progress request: `{ "progress": 65 }`. Team assignment request: `{ "userId": "665000000000000000000004" }`. Team assignment accepts active same-company users with roles PROJECT_MANAGER, SITE_ENGINEER, ACCOUNTANT, or WORKER; the project manager is already part of the team and cannot be added twice.

Successful project reads and writes use the standard success envelope. A project detail response includes the project fields plus safe `projectManagerId` and `createdBy` summaries. A team response is shaped as:

```json
{
  "success": true,
  "message": "Project retrieved",
  "data": {
    "_id": "665000000000000000000010",
    "projectName": "Riverside Bridge",
    "projectCode": "BR-2026-01",
    "clientName": "Riverside Council",
    "projectType": "infrastructure",
    "budget": 1200000,
    "contractAmount": 1450000,
    "status": "planning",
    "priority": "high",
    "progress": 0,
    "projectManagerId": {
      "_id": "665000000000000000000003",
      "fullName": "Morgan Example",
      "email": "morgan@example.test",
      "role": "PROJECT_MANAGER"
    }
  }
}
```

```json
{
  "success": true,
  "message": "Project team retrieved",
  "data": {
    "projectManager": { "_id": "665000000000000000000003", "fullName": "Morgan Example", "email": "morgan@example.test", "role": "PROJECT_MANAGER" },
    "members": [{ "_id": "665000000000000000000004", "fullName": "Jordan Example", "email": "jordan@example.test", "role": "SITE_ENGINEER" }]
  }
}
```

Project managers can edit delivery details, schedule, budget, status, priority, and progress on their authorized projects, but cannot change ownership, project code, client/contract details, or project type. Only COMPANY_ADMIN can reassign the project manager or delete projects. A deletion blocked by linked tasks/expenses returns `409`. Invalid input returns `400`; unauthorized role or tenant access returns `403` or a scoped `404`.

Worker create body:

```json
{
  "fullName": "Jordan Example",
  "phone": "+1-555-0110",
  "designation": "Electrician",
  "dailyWage": 220,
  "joiningDate": "2026-02-01"
}
```

Material create body:

```json
{
  "materialName": "Cement",
  "category": "Building",
  "unit": "bag",
  "quantity": 100,
  "minimumStock": 15,
  "unitPrice": 8.5
}
```

Expense create body requires `expenseTitle`, positive `amount`, allowed `category`, `expenseDate`, `paymentMethod`, and a same-company `projectId`. The API assigns `recordedBy`.

Task create body requires `taskName`, same-company `projectId`, `startDate`, `dueDate`, and may include same-company `assignedWorkerIds`, `priority`, and `status`.

User create body:

```json
{
  "fullName": "Morgan Example",
  "email": "morgan@example.test",
  "password": "Strong-Example-1!",
  "role": "PROJECT_MANAGER"
}
```

## Role permission summary

| Role | Company data |
|---|---|
| SUPER_ADMIN | Platform company/user read and company status management only; no tenant CRUD |
| COMPANY_ADMIN | Full tenant CRUD, including user and company-profile administration |
| PROJECT_MANAGER | Project create/read/update, task CRUD, and read access to workers/materials/expenses |
| SITE_ENGINEER | Read projects/workers/materials; read/update assigned tasks |
| ACCOUNTANT | Read company/projects; CRUD expenses |
| WORKER | Read assigned projects/tasks; update assigned task status/completion |

The service layer further filters projects, tasks, workers, and expenses by assigned project or worker IDs for limited roles.

Project-specific access: COMPANY_ADMIN has project CRUD and team management; PROJECT_MANAGER can create/read/update authorized projects and manage their teams, but cannot delete or reassign ownership; SITE_ENGINEER and WORKER can only read assigned projects; ACCOUNTANT can read authorized company projects; SUPER_ADMIN uses platform endpoints and cannot access company project records through tenant routes.

## Status codes and errors

- `400` invalid input/date/enum/reference or expired/used reset token
- `401` missing/invalid/expired bearer or refresh session, or invalid credentials
- `403` wrong origin, denied role, or cross-company scope
- `404` unknown endpoint or resource within the authorized company
- `409` duplicate unique value or deletion blocked by dependencies
- `429` authentication rate limit exceeded
- `503` database unavailable or replica-set transactions unsupported
- `500` unexpected server failure; internal details are not exposed

Validation response example:

```json
{
  "success": false,
  "message": "Request validation failed",
  "data": null,
  "errors": [{ "path": "email", "message": "Invalid email address" }]
}
```

## Configuration and installation

Copy `server/.env.example` to `server/.env`; set `MONGODB_URI` to a replica-set-backed database.

| Variable | Purpose |
|---|---|
| `PORT`, `NODE_ENV` | API listener port and development/test/production mode |
| `CLIENT_ORIGIN` | Exact allowed browser origin for CORS and mutation origin checks (local default: `http://127.0.0.1:5173`) |
| `MONGODB_URI`, `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | MongoDB connection and selection timeout |
| `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN` | Signing secret and access-token lifetime |
| `JWT_REFRESH_EXPIRES_IN` | Refresh-session lifetime |
| `JWT_ISSUER`, `JWT_AUDIENCE` | Required access-token claims |
| `COOKIE_NAME`, `COOKIE_SECURE`, `COOKIE_SAME_SITE` | Refresh-cookie name and security attributes |
| `PASSWORD_RESET_EXPIRES_IN`, `PASSWORD_RESET_BASE_URL` | Reset token lifetime and client reset page |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_SECURE`, `EMAIL_FROM` | Production reset-email delivery |
| `VITE_API_URL` | Client API base URL; Vite proxy is used when unset |

Production requires a strong non-placeholder JWT secret, Secure/Strict cookies, and SMTP credentials. See [README.md](../README.md) for setup, run, test, and build commands.
