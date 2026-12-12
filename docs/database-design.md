# Database Design

MongoDB documents use Mongoose timestamps, strict schemas, ObjectId references, and resource indexes. Authentication workflows that modify multiple records require a replica set or mongos deployment for transactions.

## Collections

| Model | Main fields and constraints | References and indexes |
|---|---|---|
| Company | Name, unique lowercase email, phone/address, optional registration number, active/inactive/suspended status | Unique email and optional unique registration number |
| User | Name, unique lowercase email, bcrypt `passwordHash` (select:false), role, status, `lastLogin`, `tokenVersion` (select:false) | `companyId` -> Company (null only for SUPER_ADMIN), optional worker and assigned project references |
| Project | Name, company-unique code, description, client name/email/phone, location/address, type, schedule, nonnegative contract amount and budget, priority, status, progress (0–100), creator | Required Company, required PROJECT_MANAGER user, creator user; unique `(companyId, projectCode)`, company/status/date and text indexes |
| Worker | Name, optional email/address, phone, designation, nonnegative daily wage, joining date, availability | Company; company/email uniqueness and availability indexes |
| Supplier | Supplier contact data | Company; supporting reference model |
| Material | Name/category/unit, nonnegative quantity/minimum stock/unit price | Company and optional supplier |
| Expense | Title/description, positive amount, category/date/payment method | Project, company, recording user |
| Task | Name/description, dates, priority/status/completion | Project, company, assigned worker references |
| RefreshSession | User/company, token hash, family and replacement IDs, token version, expiry, revocation, limited device metadata | Unique token hash; user/family/revocation indexes; TTL purge index |
| PasswordResetToken | User/company, token hash, expiry, consumed timestamp | Unique token hash; user and TTL indexes |
| AuditLog | Event type, user/company/resource, request ID, IP address, allowlisted metadata | Event, user, company, and occurrence-time indexes |

Roles are SUPER_ADMIN, COMPANY_ADMIN, PROJECT_MANAGER, SITE_ENGINEER, ACCOUNTANT, and WORKER. Project type is constrained to residential, commercial, industrial, infrastructure, renovation, or other; priority to low, medium, high, or critical; status to planning, active, on-hold, completed, or cancelled. Project start/expected dates and actual end dates are validated, as are nonnegative financial amounts and progress from 0 to 100. Other model enums constrain expense categories, payment methods, task priorities, and availability.

Project team assignments reuse `User.assignedProjectIds`; no duplicate team-member collection or user records are created. Project deletion is transactionally rejected while tasks or expenses reference the project; allowed deletion removes user assignment references and writes an audit event.

## Tenant and session strategy

Every tenant-owned document has a required company reference. Services derive ownership from `request.auth.companyId`, overwrite body ownership on create, include company scope in every read/update/delete, and validate referenced data against the same company. Platform SUPER_ADMIN operations use separate endpoints.

Refresh and password reset secrets are random opaque values; only SHA-256 digests are persisted. Access JWTs are not stored in MongoDB; database token versions enable revocation. Password hashes and token versions are excluded from normal reads and API output.

## Test data

Automated tests start an isolated one-member MongoDB replica set in a temporary directory, using the locally installed mongod binary when available. They never connect to or delete the application's configured database.
