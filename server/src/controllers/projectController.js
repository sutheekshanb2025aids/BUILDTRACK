import { projectService } from '../services/projectService.js';
import { resolveTenantScope } from '../services/tenantScope.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { successResponse } from '../utils/responses.js';

function companyScope(request) {
  return resolveTenantScope(request, request.validated.query?.companyId);
}

export const projectController = {
  list: asyncHandler(async (request, response) => {
    const result = await projectService.list(
      request.validated.query,
      companyScope(request),
      request.auth,
    );
    return successResponse(response, {
      message: 'Projects retrieved',
      data: result.items,
      meta: result.meta,
    });
  }),

  summary: asyncHandler(async (request, response) => {
    const summary = await projectService.summary(companyScope(request), request.auth);
    return successResponse(response, { message: 'Project summary retrieved', data: summary });
  }),

  managers: asyncHandler(async (request, response) => {
    const managers = await projectService.managers(companyScope(request), request.auth);
    return successResponse(response, { message: 'Project managers retrieved', data: managers });
  }),

  createManager: asyncHandler(async (request, response) => {
    const manager = await projectService.createManager(
      request.validated.body,
      resolveTenantScope(request),
      request.auth,
      request,
    );
    return successResponse(response, {
      status: 201,
      message: 'Project manager created',
      data: manager,
    });
  }),

  getById: asyncHandler(async (request, response) => {
    const project = await projectService.getById(
      request.validated.params.id,
      companyScope(request),
      request.auth,
    );
    return successResponse(response, { message: 'Project retrieved', data: project });
  }),

  create: asyncHandler(async (request, response) => {
    const project = await projectService.create(
      request.validated.body,
      resolveTenantScope(request),
      request.auth,
      request,
    );
    return successResponse(response, {
      status: 201,
      message: 'Project created',
      data: project,
    });
  }),

  update: asyncHandler(async (request, response) => {
    const project = await projectService.update(
      request.validated.params.id,
      request.validated.body,
      companyScope(request),
      request.auth,
      request,
    );
    return successResponse(response, { message: 'Project updated', data: project });
  }),

  updateProgress: asyncHandler(async (request, response) => {
    const project = await projectService.updateProgress(
      request.validated.params.id,
      request.validated.body.progress,
      companyScope(request),
      request.auth,
      request,
    );
    return successResponse(response, { message: 'Project progress updated', data: project });
  }),

  remove: asyncHandler(async (request, response) => {
    await projectService.remove(
      request.validated.params.id,
      companyScope(request),
      request.auth,
      request,
    );
    return successResponse(response, { message: 'Project deleted', data: null });
  }),

  team: asyncHandler(async (request, response) => {
    const team = await projectService.team(
      request.validated.params.id,
      companyScope(request),
      request.auth,
    );
    return successResponse(response, { message: 'Project team retrieved', data: team });
  }),

  eligibleTeamMembers: asyncHandler(async (request, response) => {
    const members = await projectService.eligibleTeamMembers(
      request.validated.params.id,
      companyScope(request),
      request.auth,
    );
    return successResponse(response, { message: 'Eligible team members retrieved', data: members });
  }),

  addTeamMember: asyncHandler(async (request, response) => {
    const team = await projectService.addTeamMember(
      request.validated.params.id,
      request.validated.body.userId,
      companyScope(request),
      request.auth,
      request,
    );
    return successResponse(response, { status: 201, message: 'Project team member assigned', data: team });
  }),

  removeTeamMember: asyncHandler(async (request, response) => {
    const team = await projectService.removeTeamMember(
      request.validated.params.id,
      request.validated.params.userId,
      companyScope(request),
      request.auth,
      request,
    );
    return successResponse(response, { message: 'Project team member removed', data: team });
  }),
};
