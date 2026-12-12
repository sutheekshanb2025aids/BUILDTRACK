import { AuditLog } from '../models/index.js';

export async function recordAudit(request, eventType, {
  userId = null,
  companyId = null,
  resourceId = null,
  metadata = {},
  session,
} = {}) {
  const safeMetadata = Object.fromEntries(
    Object.entries(metadata).filter(([key, value]) =>
      /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)
      && (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean')),
  );
  const [entry] = await AuditLog.create([{
    userId,
    companyId,
    eventType,
    resourceId,
    requestId: request.requestId,
    ipAddress: request.ip,
    metadata: safeMetadata,
  }], session ? { session } : undefined);
  return entry;
}
