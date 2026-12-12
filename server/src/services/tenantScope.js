import { HttpError } from '../utils/httpError.js';

export function resolveTenantScope(request, requestedCompanyId) {
  if (!request.auth) throw new HttpError(401, 'Authentication required');
  if (request.auth.role === 'SUPER_ADMIN' || !request.auth.companyId) {
    throw new HttpError(403, 'Platform users must use dedicated platform operations');
  }
  if (requestedCompanyId && requestedCompanyId !== request.auth.companyId) {
    throw new HttpError(403, "The requested company is outside the authenticated user's scope");
  }
  return request.auth.companyId;
}
