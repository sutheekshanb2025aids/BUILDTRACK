import { Company, PasswordResetToken, RefreshSession, User } from '../models/index.js';
import { recordAudit } from '../services/auditService.js';
import { withMongoTransaction } from '../services/transactionService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';
import { successResponse } from '../utils/responses.js';

function platformUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    companyId: user.companyId?.toString() || null,
    status: user.status,
  };
}

export const platformController = {
  listCompanies: asyncHandler(async (request, response) => {
    const { page, limit } = request.validated.query;
    const [companies, total] = await Promise.all([
      Company.find().sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Company.countDocuments(),
    ]);
    await recordAudit(request, 'PLATFORM_ACCESS', {
      userId: request.auth.userId,
      metadata: { operation: 'list_companies', page, limit },
    });
    return successResponse(response, {
      message: 'Platform companies retrieved',
      data: companies,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  }),

  getCompany: asyncHandler(async (request, response) => {
    const company = await Company.findById(request.validated.params.id).lean();
    if (!company) throw new HttpError(404, 'Company not found');
    await recordAudit(request, 'PLATFORM_ACCESS', {
      userId: request.auth.userId,
      resourceId: company._id,
      metadata: { operation: 'read_company' },
    });
    return successResponse(response, { message: 'Platform company retrieved', data: company });
  }),

  updateCompanyStatus: asyncHandler(async (request, response) => {
    const company = await withMongoTransaction(async (session) => {
      const record = await Company.findById(request.validated.params.id).session(session);
      if (!record) throw new HttpError(404, 'Company not found');

      const wasActive = record.status === 'active';
      record.status = request.validated.body.status;
      await record.save({ session });

      if (wasActive && record.status !== 'active') {
        await User.updateMany(
          { companyId: record._id },
          { $inc: { tokenVersion: 1 } },
          { session },
        );
        await RefreshSession.updateMany(
          { companyId: record._id, revokedAt: null },
          { $set: { revokedAt: new Date() } },
          { session },
        );
        await PasswordResetToken.updateMany(
          { companyId: record._id, consumedAt: null },
          { $set: { consumedAt: new Date() } },
          { session },
        );
      }

      await recordAudit(request, 'PLATFORM_ACCESS', {
        userId: request.auth.userId,
        resourceId: record._id,
        metadata: { operation: 'update_company_status', status: record.status },
        session,
      });
      return record.toObject();
    });
    return successResponse(response, { message: 'Company status updated', data: company });
  }),

  listCompanyUsers: asyncHandler(async (request, response) => {
    const { id } = request.validated.params;
    const { page, limit } = request.validated.query;
    const companyExists = await Company.exists({ _id: id });
    if (!companyExists) throw new HttpError(404, 'Company not found');
    const [users, total] = await Promise.all([
      User.find({ companyId: id }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments({ companyId: id }),
    ]);
    await recordAudit(request, 'PLATFORM_ACCESS', {
      userId: request.auth.userId,
      resourceId: id,
      metadata: { operation: 'list_company_users', page, limit },
    });
    return successResponse(response, {
      message: 'Platform company users retrieved',
      data: users.map(platformUser),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  }),
};
