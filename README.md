# BuildTrack

BuildTrack is a construction management monorepo with a React 19/Vite client and an Express/Mongoose API. Phases 1–3 provide the application foundation, multi-tenant data model, authentication, session security, and role-based API access. Phase 4 adds tenant-scoped project management, including project dashboard/listing, project details and editing, progress tracking, and team assignment.

## Requirements and installation

- Node.js 20 or newer and npm 10 or newer
- MongoDB Community Server 7 or newer (local default: `mongodb://127.0.0.1:27017/buildtrack`)

From the repository root:

```powershell
npm install
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Set `MONGODB_URI` in `server\.env` if MongoDB uses another local or managed deployment. Authentication registration, password reset, and session revocation use MongoDB transactions, so use a replica set (including for local development). A standalone MongoDB accepts health/read operations but returns `503` for transaction-backed authentication workflows.

For local development, use a separate data directory and port rather than reconfiguring an existing MongoDB service:

```powershell
mongod --replSet rs0 --dbpath C:\data\buildtrack-rs --port 27018
# In a second terminal:
mongosh --port 27018 --eval "rs.initiate()"
```

Then set `MONGODB_URI=mongodb://127.0.0.1:27018/buildtrack?replicaSet=rs0` in `server\.env`. The API waits for MongoDB before listening and reports readiness at `/api/v1/health`.

## Run

```powershell
npm run dev
```

- Client: `http://127.0.0.1:5173`
- API: `http://localhost:5000`
- Health/readiness: `http://localhost:5000/api/v1/health`

The client can also be started separately with `npm run dev --workspace client`; the API with `npm run dev --workspace server`.

## Initial platform administrator

Company self-registration creates a `COMPANY_ADMIN`, not a platform administrator. Create the first `SUPER_ADMIN` once using the private bootstrap command, with the API stopped and a trusted database configured. Supply `SUPER_ADMIN_NAME`, `SUPER_ADMIN_EMAIL`, and `SUPER_ADMIN_PASSWORD` in the process environment; do not put the password in source control or command history. The command refuses to create another platform administrator if one already exists.

## Verify

```powershell
npm test
npm run build
npm run lint --workspace client
```

Backend tests launch an isolated, disposable MongoDB replica set and never connect to or delete the configured application database. The test helper uses the installed local MongoDB binary when available.

## Environment

`server/.env.example` documents API, MongoDB, JWT, cookie, password-reset, and optional SMTP variables. In production, set a unique strong `JWT_ACCESS_SECRET`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=strict`, exact `CLIENT_ORIGIN`, and SMTP delivery settings. Development can use the `.dev-emails/` outbox for password reset links. Never expose the development server or its email files publicly.

`client/.env.example` configures `VITE_API_URL` (default: `http://localhost:5000/api/v1`). The API client sends credentials for the HttpOnly refresh cookie and keeps access tokens in memory rather than persistent browser storage.

## Project management

Open **Projects** after signing in to view the projects available to your role. Company administrators and project managers can create projects; permitted users can view and update authorized projects. Company administrators can assign project managers, while company administrators and project managers can manage project teams. Project deletion is limited to company administrators and is rejected if the project has linked tasks or expenses.

Project list filters, sorting, summary cards, and pagination use authenticated API data. Team assignments reuse existing company users; the project API derives tenant scope from the authenticated session and never treats a submitted company ID as authority. See [docs/api-documentation.md](./docs/api-documentation.md) for request schemas and the project-specific permission matrix.

## Scope and limitations

Phase 3 establishes JWT authentication, password hashing/reset, rotating refresh sessions, six-role permission checks, platform operations, and authenticated company-level isolation. Phase 4 is limited to project management. Task, worker, inventory transaction, purchasing, expense, reporting, and notification user experiences remain future work. See [docs/architecture.md](./docs/architecture.md), [docs/api-documentation.md](./docs/api-documentation.md), [docs/database-design.md](./docs/database-design.md), [docs/development-roadmap.md](./docs/development-roadmap.md), and [docs/security.md](./docs/security.md).
