import mongoose from 'mongoose';
import { Company, Expense, Project, Task, User } from '../models/index.js';
import { HttpError } from '../utils/httpError.js';
import { hashPassword } from './authCrypto.js';
import { withMongoTransaction } from './transactionService.js';
import { recordAudit } from './auditService.js';
import { projectVisibilityFilter } from './resourceService.js';

const teamEligibleRoles = ['PROJECT_MANAGER', 'SITE_ENGINEER', 'ACCOUNTANT', 'WORKER'];
const managerEditFields = new Set([
  'projectName',
  'description',
  'location',
  'address',
  'startDate',
  'expectedEndDate',
  'actualEndDate',
  'budget',
  'status',
  'priority',
  'progress',
]);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function projectQuery(auth, companyId, id) {
  const clauses = [{ companyId }];
  const visibility = await projectVisibilityFilter(auth);
  if (Object.keys(visibility).length) clauses.push(visibility);
  if (id) clauses.push({ _id: id });
  return clauses.length === 1 ? clauses[0] : { $and: clauses };
}

async function queryFilter(query, companyId, auth) {
  const clauses = [await projectQuery(auth, companyId)];
  if (query.status) clauses.push({ status: query.status });
  if (query.projectType) clauses.push({ projectType: query.projectType });
  if (query.priority) clauses.push({ priority: query.priority });
  if (query.projectManagerId) clauses.push({ projectManagerId: query.projectManagerId });
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), 'i');
    clauses.push({ $or: [{ projectName: pattern }, { projectCode: pattern }] });
  }
  return { $and: clauses };
}

async function aggregateProjectFilter(companyId, auth) {
  const filter = { companyId: new mongoose.Types.ObjectId(companyId) };
  if (auth.role === 'PROJECT_MANAGER') {
    filter.$or = [
      { projectManagerId: new mongoose.Types.ObjectId(auth.userId) },
      { _id: { $in: (auth.assignedProjectIds || []).map((id) => new mongoose.Types.ObjectId(id)) } },
    ];
  } else if (auth.role === 'SITE_ENGINEER') {
    filter._id = { $in: (auth.assignedProjectIds || []).map((id) => new mongoose.Types.ObjectId(id)) };
  } else if (auth.role === 'WORKER') {
    const visibility = await projectVisibilityFilter(auth);
    filter._id = {
      $in: visibility._id.$in.map((id) => new mongoose.Types.ObjectId(id)),
    };
  }
  return filter;
}

function sortFor(query) {
  if (query.sort === 'oldest') return { createdAt: 1, _id: 1 };
  if (query.sort === 'budget') return { budget: query.sortOrder === 'asc' ? 1 : -1, _id: 1 };
  if (query.sort === 'completionDate') return { expectedEndDate: query.sortOrder === 'asc' ? 1 : -1, _id: 1 };
  if (query.sortBy) {
    return {
      [query.sortBy]: query.sortOrder === 'asc' ? 1 : -1,
      _id: 1,
    };
  }
  return { createdAt: -1, _id: 1 };
}

function populatedProject(query) {
  return query
    .populate('projectManagerId', 'fullName email role')
    .populate('createdBy', 'fullName email role');
}

async function findProject(id, companyId, auth, session) {
  let query = populatedProject(Project.findOne(await projectQuery(auth, companyId, id)));
  if (session) query = query.session(session);
  const project = await query.lean();
  if (!project) throw new HttpError(404, 'Project not found');
  return project;
}

async function assertProjectManager(projectManagerId, companyId, session) {
  const query = User.findOne({
    _id: projectManagerId,
    companyId,
    role: 'PROJECT_MANAGER',
    status: 'active',
  }).select('_id');
  if (session) query.session(session);
  const manager = await query;
  if (!manager) throw new HttpError(400, 'Project manager must be an active PROJECT_MANAGER in this company');
  return manager;
}

export const projectService = {
  async createManager(data, companyId, auth, request) {
    if (auth.role !== 'COMPANY_ADMIN') {
      throw new HttpError(403, 'Only company administrators may create project managers');
    }

    return withMongoTransaction(async (session) => {
      const company = await Company.findOne({ _id: companyId, status: 'active' }).session(session);
      if (!company) throw new HttpError(403, 'An active company is required');

      const [manager] = await User.create([{
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        passwordHash: await hashPassword(data.password),
        role: 'PROJECT_MANAGER',
        companyId,
        status: 'active',
      }], { session });
      await recordAudit(request, 'USER_ROLE_CHANGED', {
        userId: auth.userId,
        companyId,
        resourceId: manager._id,
        metadata: { newRole: manager.role, action: 'created' },
        session,
      });
      return manager.toJSON();
    });
  },

  async list(query, companyId, auth) {
    const filter = await queryFilter(query, companyId, auth);
    const skip = (query.page - 1) * query.limit;
    const [items, total] = await Promise.all([
      populatedProject(
        Project.find(filter)
          .sort(sortFor(query))
          .skip(skip)
          .limit(query.limit),
      ).lean(),
      Project.countDocuments(filter),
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

  async summary(companyId, auth) {
    const [summary = {}] = await Project.aggregate([
      { $match: await aggregateProjectFilter(companyId, auth) },
      {
        $group: {
          _id: null,
          totalProjects: { $sum: 1 },
          activeProjects: { $sum: { $cond: [{ $eq: ['$status', 'active'] }, 1, 0] } },
          planningProjects: { $sum: { $cond: [{ $eq: ['$status', 'planning'] }, 1, 0] } },
          completedProjects: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
          onHoldProjects: { $sum: { $cond: [{ $eq: ['$status', 'on-hold'] }, 1, 0] } },
          totalBudget: { $sum: '$budget' },
        },
      },
    ]);
    return {
      totalProjects: summary.totalProjects || 0,
      activeProjects: summary.activeProjects || 0,
      planningProjects: summary.planningProjects || 0,
      completedProjects: summary.completedProjects || 0,
      onHoldProjects: summary.onHoldProjects || 0,
      totalBudget: summary.totalBudget || 0,
    };
  },

  async managers(companyId, auth) {
    let filter = {
      companyId,
      role: 'PROJECT_MANAGER',
      status: 'active',
    };
    if (auth.role !== 'COMPANY_ADMIN') {
      const visibleProjectIds = await Project.distinct('_id', await projectQuery(auth, companyId));
      const managerIds = await Project.distinct('projectManagerId', {
        companyId,
        _id: { $in: visibleProjectIds },
      });
      filter = { ...filter, _id: { $in: managerIds } };
    }
    return User.find(filter)
      .select('fullName email role')
      .sort({ fullName: 1, _id: 1 })
      .limit(500)
      .lean();
  },

  async getById(id, companyId, auth) {
    return findProject(id, companyId, auth);
  },

  async create(data, companyId, auth, request) {
    const projectManagerId = auth.role === 'PROJECT_MANAGER'
      ? auth.userId
      : data.projectManagerId;
    if (auth.role === 'PROJECT_MANAGER' && data.projectManagerId && data.projectManagerId !== auth.userId) {
      throw new HttpError(403, 'Project managers cannot assign project ownership');
    }
    if (!projectManagerId) throw new HttpError(400, 'A project manager is required');

    return withMongoTransaction(async (session) => {
      const company = await Company.findOne({ _id: companyId, status: 'active' }).session(session);
      if (!company) throw new HttpError(403, 'An active company is required');
      await assertProjectManager(projectManagerId, companyId, session);

      const [project] = await Project.create([{
        ...data,
        projectManagerId,
        companyId,
        createdBy: auth.userId,
      }], { session });
      await recordAudit(request, 'PROJECT_CREATED', {
        userId: auth.userId,
        companyId,
        resourceId: project._id,
        metadata: { projectCode: project.projectCode },
        session,
      });
      return findProject(project._id, companyId, auth, session);
    });
  },

  async update(id, data, companyId, auth, request) {
    if (auth.role === 'PROJECT_MANAGER') {
      const forbidden = Object.keys(data).filter((field) => !managerEditFields.has(field));
      if (forbidden.length) {
        throw new HttpError(403, 'Project managers cannot change project ownership, code, client, contract, or type');
      }
    }
    if (data.projectManagerId && auth.role !== 'COMPANY_ADMIN') {
      throw new HttpError(403, 'Only company administrators may reassign project ownership');
    }

    return withMongoTransaction(async (session) => {
      const project = await Project.findOne(await projectQuery(auth, companyId, id)).session(session);
      if (!project) throw new HttpError(404, 'Project not found');
      if (data.projectManagerId) {
        await assertProjectManager(data.projectManagerId, companyId, session);
      }
      const changedFields = Object.keys(data);
      project.set(data);
      await project.save({ session });
      await recordAudit(request, 'PROJECT_UPDATED', {
        userId: auth.userId,
        companyId,
        resourceId: project._id,
        metadata: { changedFields: changedFields.join(',') },
        session,
      });
      return findProject(project._id, companyId, auth, session);
    });
  },

  async updateProgress(id, progress, companyId, auth, request) {
    return withMongoTransaction(async (session) => {
      const project = await Project.findOne(await projectQuery(auth, companyId, id)).session(session);
      if (!project) throw new HttpError(404, 'Project not found');
      project.progress = progress;
      await project.save({ session });
      await recordAudit(request, 'PROJECT_PROGRESS_UPDATED', {
        userId: auth.userId,
        companyId,
        resourceId: project._id,
        metadata: { progress },
        session,
      });
      return findProject(project._id, companyId, auth, session);
    });
  },

  async remove(id, companyId, auth, request) {
    await withMongoTransaction(async (session) => {
      const project = await Project.findOne(await projectQuery(auth, companyId, id)).session(session);
      if (!project) throw new HttpError(404, 'Project not found');

      const [hasTasks, hasExpenses] = await Promise.all([
        Task.exists({ companyId, projectId: project._id }).session(session),
        Expense.exists({ companyId, projectId: project._id }).session(session),
      ]);
      if (hasTasks || hasExpenses) {
        throw new HttpError(409, 'Project cannot be deleted while tasks or expenses are linked to it');
      }

      await User.updateMany(
        { companyId, assignedProjectIds: project._id },
        { $pull: { assignedProjectIds: project._id } },
        { session },
      );
      await Project.deleteOne({ _id: project._id, companyId }, { session });
      await recordAudit(request, 'PROJECT_DELETED', {
        userId: auth.userId,
        companyId,
        resourceId: project._id,
        metadata: { projectCode: project.projectCode },
        session,
      });
    });
  },

  async team(id, companyId, auth) {
    const project = await findProject(id, companyId, auth);
    const members = await User.find({
      companyId,
      status: 'active',
      role: { $in: teamEligibleRoles },
      assignedProjectIds: project._id,
      _id: { $ne: project.projectManagerId?._id || project.projectManagerId },
    })
      .select('fullName email role')
      .sort({ fullName: 1, _id: 1 })
      .lean();
    return {
      projectManager: project.projectManagerId,
      members,
    };
  },

  async eligibleTeamMembers(id, companyId, auth) {
    const project = await findProject(id, companyId, auth);
    return User.find({
      companyId,
      status: 'active',
      role: { $in: teamEligibleRoles },
      assignedProjectIds: { $ne: project._id },
      _id: { $ne: project.projectManagerId?._id || project.projectManagerId },
    })
      .select('fullName email role')
      .sort({ fullName: 1, _id: 1 })
      .limit(500)
      .lean();
  },

  async addTeamMember(id, userId, companyId, auth, request) {
    await withMongoTransaction(async (session) => {
      const project = await Project.findOne(await projectQuery(auth, companyId, id)).session(session);
      if (!project) throw new HttpError(404, 'Project not found');
      if (project.projectManagerId.toString() === userId) {
        throw new HttpError(409, 'The project manager is already part of the project team');
      }

      const user = await User.findOne({
        _id: userId,
        companyId,
        status: 'active',
        role: { $in: teamEligibleRoles },
      }).session(session);
      if (!user) throw new HttpError(400, 'Team member must be an active eligible user in this company');
      if (user.assignedProjectIds.some((projectId) => projectId.equals(project._id))) {
        throw new HttpError(409, 'This user is already assigned to the project');
      }

      const update = await User.updateOne(
        {
          _id: user._id,
          companyId,
          status: 'active',
          role: { $in: teamEligibleRoles },
          assignedProjectIds: { $ne: project._id },
        },
        { $addToSet: { assignedProjectIds: project._id } },
        { session },
      );
      if (update.modifiedCount !== 1) {
        throw new HttpError(409, 'Team assignment changed; reload the project and try again');
      }
      await recordAudit(request, 'PROJECT_TEAM_MEMBER_ASSIGNED', {
        userId: auth.userId,
        companyId,
        resourceId: project._id,
        metadata: { memberUserId: user._id.toString(), role: user.role },
        session,
      });
    });
    return this.team(id, companyId, auth);
  },

  async removeTeamMember(id, userId, companyId, auth, request) {
    await withMongoTransaction(async (session) => {
      const project = await Project.findOne(await projectQuery(auth, companyId, id)).session(session);
      if (!project) throw new HttpError(404, 'Project not found');
      const update = await User.updateOne(
        {
          _id: userId,
          companyId,
          role: { $in: teamEligibleRoles },
          assignedProjectIds: project._id,
        },
        { $pull: { assignedProjectIds: project._id } },
        { session },
      );
      if (update.modifiedCount !== 1) throw new HttpError(404, 'Project team member not found');
      await recordAudit(request, 'PROJECT_TEAM_MEMBER_REMOVED', {
        userId: auth.userId,
        companyId,
        resourceId: project._id,
        metadata: { memberUserId: userId },
        session,
      });
    });
    return this.team(id, companyId, auth);
  },
};

export { teamEligibleRoles };
