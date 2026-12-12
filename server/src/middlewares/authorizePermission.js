import { hasPermission } from '../config/permissions.js';
import { recordAudit } from '../services/auditService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

export function requirePermission(permission) {
  return asyncHandler(async (request, _response, next) => {
    if (!request.auth) throw new HttpError(401, 'Authentication required');
    if (!hasPermission(request.auth.role, permission)) {
      await recordAudit(request, 'UNAUTHORIZED_ACCESS', {
        userId: request.auth.userId,
        companyId: request.auth.companyId,
        metadata: {
          permission,
          method: request.method,
          path: request.path,
        },
      });
      throw new HttpError(403, 'Insufficient permission');
    }
    next();
  });
}
