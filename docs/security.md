# BuildTrack Security Foundation

## Authentication and sessions

- Passwords use bcrypt (12 rounds); password hashes and token versions are not returned by API serialization.
- Access JWTs use HS256, issuer/audience checks, short configurable expiry, and a database-backed token version. The API reloads the account and company status for each authenticated request.
- Refresh tokens are random opaque values. Only SHA-256 hashes are persisted; refresh rotates the token, detects replay, and revokes the token family. Cookies are HttpOnly and SameSite=Strict; production requires Secure cookies.
- Password reset uses one-time hashed tokens with expiry. Password reset and change invalidate existing access/refresh sessions.
- Auth mutation endpoints require the configured exact origin. Credentialed CORS, Helmet, and per-operation rate limits are enabled.
- Production requires an explicit JWT secret and SMTP credentials. Development reset instructions go to ignored, owner-readable `.dev-emails/` files; do not expose this directory.

## Authorization and tenant boundaries

All company-owned CRUD reads/writes derive the company from authenticated user context; a supplied `companyId` is rejected if it differs. Related records are validated in the same tenant. Platform-level company/user access is restricted to SUPER_ADMIN-only routes and is audited. Company suspension increments user token versions and revokes refresh sessions transactionally.

Role permissions are centralized in `server/src/config/permissions.js`. The six roles are SUPER_ADMIN, COMPANY_ADMIN, PROJECT_MANAGER, SITE_ENGINEER, ACCOUNTANT, and WORKER. The UI permission matrix is for navigation only; backend checks are authoritative.

## Operational limits

- Transactions require a MongoDB replica set or mongos deployment.
- Use TLS at the deployment edge and protect MongoDB with network access controls, authentication, and backups.
- Configure and rotate a high-entropy `JWT_ACCESS_SECRET`; do not commit real `.env` files.
- Bootstrap the initial platform administrator once using the private `bootstrap:super-admin` command. No public SUPER_ADMIN registration endpoint exists.
- Phase 4 workflow controls, operational monitoring/alerting, external security review, and production deployment hardening remain future work.

## Tests

Automated API tests use a disposable in-memory replica set (or an installed local MongoDB binary isolated in a temporary directory), never the configured application database. Tests cover token rotation/reuse, password reset/change, role permissions, origin/rate-limit checks, platform access, and cross-company isolation.
