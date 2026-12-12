# BuildTrack Architecture

## Monorepo

- `client/`: React 19, Vite, Tailwind CSS, React Router, Redux Toolkit, Axios, Recharts, and Lucide React.
- `server/`: Node.js ES modules, Express 5, Mongoose, Zod, JWT, bcrypt, Helmet, and Nodemailer.
- `docs/`: architecture, database, API, roadmap, and security documentation.

## Backend layers

- `config/`: validated environment, permission matrix, and MongoDB lifecycle.
- `models/`: company data, users, refresh sessions, reset tokens, and audit records.
- `validators/`: strict Zod request-body, parameter, and query contracts.
- `middlewares/`: authentication, RBAC, same-origin checks, request IDs, validation, and centralized errors.
- `routes/`: versioned health, authentication, platform, tenant resource endpoints, and project-specific routes.
- `controllers/`: HTTP request/response orchestration.
- `services/`: credential/session workflows, audit/email delivery, transactions, CRUD, and tenant-scoped access.
- `utils/`: async error propagation, HTTP errors, and response formatting.
- `tests/`: Node built-in test runner and disposable replica-set integration tests.

## Startup and API conventions

The API validates environment variables and waits for MongoDB before listening. `GET /api/v1/health` reports database readiness. SIGINT/SIGTERM close the HTTP listener and MongoDB connection. Development binds to loopback; production binds to all interfaces and requires secure JWT, cookie, and mail configuration.

API base path is `/api/v1`. Success responses use `{ "success": true, "message": "...", "data": ... }`; list responses include pagination metadata. Errors use `{ "success": false, "message": "...", "data": null }`, optionally with validation errors.

## Authentication and tenant boundary

Access tokens are short-lived HS256 JWTs held in client memory. Refresh tokens are opaque, stored only as SHA-256 hashes, rotated on every refresh, and delivered in a SameSite=Strict, HttpOnly cookie. The API reloads user/company state and token version on every authenticated request. Password operations and registration use MongoDB transactions; authentication events are audited.

Every company-owned record is scoped using `request.auth.companyId`; query/body `companyId` is never an authorization source. Cross-company reads and references are filtered or rejected. `SUPER_ADMIN` uses dedicated platform endpoints and cannot use company CRUD routes. The frontend permission checks only shape navigation; server middleware enforces every permission.

## Project management

Project REST operations are implemented in a dedicated project router/controller/service while preserving the `/api/v1/projects` base paths. Project listing, summary, detail, update, and team queries enforce the authenticated tenant and role visibility in database filters. The service validates manager/team membership against active users in the same company, records project mutations in the audit log, and deletes projects only when task/expense references do not exist. Project team membership uses the existing `User.assignedProjectIds` relationship.

The client contains project portfolio/dashboard, create/edit, detail, and team views. Dashboard totals and list filters are fetched from the API; the client uses the existing in-memory access-token and HttpOnly refresh-cookie arrangement.

## Phase boundary

Phases 1–3 provide the foundation, tenant data model, and authentication/authorization foundation. Phase 4 implements project management only; task, worker, inventory, procurement, expense, reporting, and notification workflows remain future work.
