import { resources } from '../config/resources.js';
import { createResourceService } from '../services/resourceService.js';
import { resolveTenantScope } from '../services/tenantScope.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/responses.js';

export function createResourceController(resourceName) {
  const config = resources[resourceName];
  const service = createResourceService(resourceName, config);
  const getScope = (request, requestedCompanyId) =>
    config.companyScoped ? resolveTenantScope(request, requestedCompanyId) : undefined;

  return {
    list: asyncHandler(async (request, response) => {
      const { items, meta } = await service.list({
        query: request.validated.query,
        companyId: getScope(request, request.validated.query.companyId),
        auth: request.auth,
      });
      return successResponse(response, {
        message: `${resourceName} retrieved`,
        data: items,
        meta,
      });
    }),

    getById: asyncHandler(async (request, response) => {
      const companyId = getScope(request, request.validated.query.companyId);
      const data = await service.getById(request.validated.params.id, companyId, request.auth);
      return successResponse(response, { message: `${resourceName} record retrieved`, data });
    }),

    create: asyncHandler(async (request, response) => {
      const payload = request.validated.body;
      const companyId = getScope(request, payload.companyId);
      const data = await service.create(payload, companyId, request.auth, request);
      return successResponse(response, {
        status: 201,
        message: `${resourceName} record created`,
        data,
      });
    }),

    update: asyncHandler(async (request, response) => {
      const companyId = getScope(request, request.validated.query.companyId);
      const data = await service.update(
        request.validated.params.id,
        request.validated.body,
        companyId,
        request.auth,
        request,
      );
      return successResponse(response, { message: `${resourceName} record updated`, data });
    }),

    remove: asyncHandler(async (request, response) => {
      const companyId = getScope(request, request.validated.query.companyId);
      await service.remove(request.validated.params.id, companyId, request.auth, request);
      return successResponse(response, {
        message: `${resourceName} record deleted`,
        data: null,
      });
    }),
  };
}
