import {
  models,
  PasswordResetToken,
  Project,
  RefreshSession,
  Task,
  User,
  Worker,
} from '../models/index.js';
import { recordAudit } from './auditService.js';
import { hashPassword } from './authCrypto.js';
import { HttpError } from '../utils/httpError.js';

const referenceRules = {
  users: [
    { field: 'companyId', model: 'companies', label: 'Company' },
    { field: 'workerId', model: 'workers', label: 'Worker', optional: true },
  ],
  projects: [
    { field: 'companyId', model: 'companies', label: 'Company' },
    { field: 'projectManagerId', model: 'users', label: 'Project manager', optional: true },
  ],
  workers: [{ field: 'companyId', model: 'companies', label: 'Company' }],
  materials: [
    { field: 'companyId', model: 'companies', label: 'Company' },
    { field: 'supplier', model: 'suppliers', label: 'Supplier', optional: true },
  ],
  expenses: [
    { field: 'companyId', model: 'companies', label: 'Company' },
    { field: 'projectId', model: 'projects', label: 'Project' },
    { field: 'recordedBy', model: 'users', label: 'Recorder' },
  ],
  tasks: [
    { field: 'companyId', model: 'companies', label: 'Company' },
    { field: 'projectId', model: 'projects', label: 'Project' },
  ],
};

async function validateReferences(resourceName, record, companyId) {
  const rules = referenceRules[resourceName] || [];

  for (const rule of rules) {
    const value = record[rule.field];
    if (value == null && rule.optional) continue;

    const filter = { _id: value };
    if (rule.model !== 'companies') filter.companyId = companyId;
    const exists = await models[rule.model].exists(filter);
    if (!exists) throw new HttpError(400, `${rule.label} does not exist in this company`);
  }

  if (resourceName === 'users' && record.assignedProjectIds?.length) {
    const projectCount = await Project.countDocuments({
      _id: { $in: record.assignedProjectIds },
      companyId,
    });
    if (projectCount !== new Set(record.assignedProjectIds.map(String)).size) {
      throw new HttpError(400, 'Every assigned project must belong to this company');
    }
  }

  if (resourceName === 'tasks' && record.assignedWorkerIds?.length) {
    const workerCount = await Worker.countDocuments({
      _id: { $in: record.assignedWorkerIds },
      companyId,
    });
    if (workerCount !== new Set(record.assignedWorkerIds.map(String)).size) {
      throw new HttpError(400, 'Every assigned worker must belong to this company');
    }
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildFilter(config, query, companyId) {
  const filter = {};
  if (config.companyScoped) filter[config.scopeField || 'companyId'] = companyId;

  for (const field of config.filterFields) {
    if (query[field] !== undefined) filter[field] = query[field];
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = config.searchFields.map((field) => ({ [field]: pattern }));
  }
  return filter;
}

async function projectIdsForRole(auth) {
  if (auth.role === 'PROJECT_MANAGER') {
    return Project.distinct('_id', {
      companyId: auth.companyId,
      $or: [
        { projectManagerId: auth.userId },
        { _id: { $in: auth.assignedProjectIds || [] } },
      ],
    });
  }
  if (auth.role === 'SITE_ENGINEER') {
    return auth.assignedProjectIds || [];
  }
  if (auth.role === 'WORKER') {
    const taskProjectIds = auth.workerId
      ? await Task.distinct('projectId', {
        companyId: auth.companyId,
        assignedWorkerIds: auth.workerId,
      })
      : [];
    return [...new Set([...(auth.assignedProjectIds || []).map(String), ...taskProjectIds.map(String)])];
  }
  return [];
}

export async function projectVisibilityFilter(auth) {
  if (auth.role === 'PROJECT_MANAGER') {
    return {
      $or: [
        { projectManagerId: auth.userId },
        { _id: { $in: auth.assignedProjectIds || [] } },
      ],
    };
  }
  if (auth.role === 'SITE_ENGINEER') {
    return { _id: { $in: auth.assignedProjectIds || [] } };
  }
  if (auth.role === 'WORKER') {
    return { _id: { $in: await projectIdsForRole(auth) } };
  }
  return {};
}

async function accessFilterFor(resourceName, auth) {
  if (!auth) throw new HttpError(401, 'Authentication required');

  if (resourceName === 'projects') {
    return projectVisibilityFilter(auth);
  }

  if (resourceName === 'tasks') {
    if (auth.role === 'PROJECT_MANAGER' || auth.role === 'SITE_ENGINEER') {
      return { projectId: { $in: await projectIdsForRole(auth) } };
    }
    if (auth.role === 'WORKER') {
      return auth.workerId ? { assignedWorkerIds: auth.workerId } : { _id: { $in: [] } };
    }
  }

  if (resourceName === 'workers' && ['PROJECT_MANAGER', 'SITE_ENGINEER'].includes(auth.role)) {
    const assignedProjectIds = await projectIdsForRole(auth);
    const assignedWorkerIds = await Task.distinct('assignedWorkerIds', {
      companyId: auth.companyId,
      projectId: { $in: assignedProjectIds },
    });
    return { _id: { $in: assignedWorkerIds } };
  }

  if (resourceName === 'expenses' && auth.role === 'PROJECT_MANAGER') {
    return { projectId: { $in: await projectIdsForRole(auth) } };
  }

  return {};
}

async function scopedFilter(config, resourceName, id, companyId, auth) {
  const clauses = [];
  if (config.companyScoped) {
    clauses.push({ [config.scopeField || 'companyId']: companyId });
  }
  if (id) clauses.push({ _id: id });
  const accessFilter = await accessFilterFor(resourceName, auth);
  if (Object.keys(accessFilter).length) clauses.push(accessFilter);
  return clauses.length === 1 ? clauses[0] : { $and: clauses };
}

function rejectForbiddenFields(resourceName, data, auth) {
  const fields = Object.keys(data);
  if (resourceName === 'tasks' && ['SITE_ENGINEER', 'WORKER'].includes(auth.role)) {
    const permitted = new Set(['status', 'completionPercentage']);
    if (fields.some((field) => !permitted.has(field))) {
      throw new HttpError(403, 'You may only update task status and completion');
    }
  }
  if (resourceName === 'projects' && auth.role === 'PROJECT_MANAGER') {
    const permitted = new Set([
      'projectName',
      'description',
      'location',
      'startDate',
      'expectedEndDate',
      'actualEndDate',
      'budget',
      'status',
      'progress',
    ]);
    if (fields.some((field) => !permitted.has(field))) {
      throw new HttpError(403, 'You may not change project ownership or identifiers');
    }
  }
}

export function createResourceService(resourceName, config) {
  const { model } = config;

  return {
    async list({ query, companyId, auth }) {
      if (config.companyScoped && !companyId) {
        throw new HttpError(403, 'A company scope is required');
      }

      const baseFilter = buildFilter(config, query, companyId);
      const roleFilter = await accessFilterFor(resourceName, auth);
      const filter = Object.keys(roleFilter).length
        ? { $and: [baseFilter, roleFilter] }
        : baseFilter;
      const sortBy = query.sortBy || 'createdAt';
      if (!config.sortFields.includes(sortBy)) {
        throw new HttpError(400, `Unsupported sort field: ${sortBy}`);
      }
      const sort = { [sortBy]: query.sortOrder === 'asc' ? 1 : -1, _id: 1 };
      const skip = (query.page - 1) * query.limit;
      const [items, total] = await Promise.all([
        model.find(filter).select('-passwordHash -tokenVersion').sort(sort).skip(skip).limit(query.limit).lean(),
        model.countDocuments(filter),
      ]);

      return {
        items,
        meta: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: Math.ceil(total / query.limit),
        },
      };
    },

    async getById(id, companyId, auth) {
      const filter = await scopedFilter(config, resourceName, id, companyId, auth);
      const item = await model.findOne(filter).select('-passwordHash -tokenVersion').lean();
      if (!item) throw new HttpError(404, `${resourceName} record not found`);
      return item;
    },

    async create(data, companyId, auth, request) {
      const payload = config.companyScoped
        ? { ...data, [config.scopeField || 'companyId']: companyId }
        : data;
      if (resourceName === 'users') {
        const { password, ...userData } = payload;
        userData.passwordHash = await hashPassword(password);
        if (userData.role === 'WORKER' && !userData.workerId) {
          throw new HttpError(400, 'A worker profile is required for WORKER accounts');
        }
        payload.fullName = userData.fullName;
        Object.assign(payload, userData);
        delete payload.password;
      }
      if (resourceName === 'projects' && auth.role === 'PROJECT_MANAGER') {
        payload.projectManagerId = auth.userId;
      }
      if (resourceName === 'expenses') {
        payload.recordedBy = auth.userId;
      }
      await validateReferences(resourceName, payload, companyId);
      const item = await model.create(payload);
      if (resourceName === 'users' && request) {
        await recordAudit(request, 'USER_ROLE_CHANGED', {
          userId: auth.userId,
          companyId,
          resourceId: item._id,
          metadata: { newRole: item.role, action: 'created' },
        });
      }
      return item;
    },

    async update(id, data, companyId, auth, request) {
      rejectForbiddenFields(resourceName, data, auth);
      const filter = await scopedFilter(config, resourceName, id, companyId, auth);
      const query = model.findOne(filter);
      if (resourceName === 'users') query.select('+tokenVersion');
      const item = await query;
      if (!item) throw new HttpError(404, `${resourceName} record not found`);

      if (resourceName === 'users') {
        if (data.role && item._id.toString() === auth.userId) {
          throw new HttpError(403, 'You cannot change your own role');
        }
        if (item.role === 'SUPER_ADMIN') {
          throw new HttpError(403, 'Company administrators cannot modify SUPER_ADMIN accounts');
        }
      }

      const oldRole = item.role;
      const oldStatus = item.status;
      item.set(data);
      await validateReferences(resourceName, item.toObject(), companyId);
      const roleChanged = resourceName === 'users' && oldRole !== item.role;
      const disabled = resourceName === 'users' && oldStatus === 'active' && item.status !== 'active';
      if (roleChanged || disabled) item.tokenVersion += 1;
      await item.save();

      if (roleChanged || disabled) {
        await RefreshSession.updateMany(
          { userId: item._id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
      }
      if (disabled) {
        await PasswordResetToken.updateMany(
          { userId: item._id, consumedAt: null },
          { $set: { consumedAt: new Date() } },
        );
      }
      if (request && roleChanged) {
        await recordAudit(request, 'USER_ROLE_CHANGED', {
          userId: auth.userId,
          companyId,
          resourceId: item._id,
          metadata: { oldRole, newRole: item.role },
        });
      }
      if (request && disabled) {
        await recordAudit(request, 'ACCOUNT_DISABLED', {
          userId: auth.userId,
          companyId,
          resourceId: item._id,
        });
      }
      return item;
    },

    async remove(id, companyId, auth, request) {
      const filter = await scopedFilter(config, resourceName, id, companyId, auth);
      const item = await model.findOne(filter).select('_id role');
      if (!item) throw new HttpError(404, `${resourceName} record not found`);
      if (resourceName === 'users' && item._id.toString() === auth.userId) {
        throw new HttpError(403, 'You cannot delete your own account');
      }

      for (const [dependentName, field] of config.dependencies) {
        const dependentModel = models[dependentName];
        const dependencyFilter = { [field]: item._id };
        if (field === 'companyId') dependencyFilter.companyId = item._id;
        const isReferenced = await dependentModel.exists(dependencyFilter);
        if (isReferenced) {
          throw new HttpError(409, `Cannot delete this ${resourceName.slice(0, -1)} while related records exist`);
        }
      }

      if (resourceName === 'users') {
        await RefreshSession.updateMany(
          { userId: item._id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
      }
      await model.deleteOne(filter);
      if (request && resourceName === 'users') {
        await recordAudit(request, 'ACCOUNT_DISABLED', {
          userId: auth.userId,
          companyId,
          resourceId: item._id,
          metadata: { action: 'deleted' },
        });
      }
    },
  };
}
