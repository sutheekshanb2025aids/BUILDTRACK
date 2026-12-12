import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { Company, User } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

const objectIdPattern = /^[a-f\d]{24}$/i;
const allowedRoles = new Set([
  'SUPER_ADMIN',
  'COMPANY_ADMIN',
  'PROJECT_MANAGER',
  'SITE_ENGINEER',
  'ACCOUNTANT',
  'WORKER',
]);

export const authenticate = asyncHandler(async (request, _response, next) => {
  const authorization = request.get('authorization') || '';
  const match = /^Bearer ([^\s]+)$/i.exec(authorization);
  if (!match) throw new HttpError(401, 'Authentication required');

  let claims;
  try {
    claims = jwt.verify(match[1], env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });
  } catch {
    throw new HttpError(401, 'Access token is invalid or expired');
  }

  if (
    !claims
    || typeof claims !== 'object'
    || !objectIdPattern.test(claims.userId || '')
    || (claims.companyId !== null && !objectIdPattern.test(claims.companyId || ''))
    || !allowedRoles.has(claims.role)
    || !Number.isInteger(claims.tokenVersion)
  ) {
    throw new HttpError(401, 'Access token is invalid or expired');
  }

  const user = await User.findById(claims.userId)
    .select('+tokenVersion')
    .lean();
  if (
    !user
    || user.status !== 'active'
    || user.role !== claims.role
    || user.tokenVersion !== claims.tokenVersion
  ) {
    throw new HttpError(401, 'Account is unavailable or the session has expired');
  }

  let companyId = null;
  if (user.role === 'SUPER_ADMIN') {
    if (user.companyId || claims.companyId !== null) {
      throw new HttpError(401, 'Access token is invalid or expired');
    }
  } else {
    if (!user.companyId || claims.companyId !== user.companyId.toString()) {
      throw new HttpError(401, 'Access token is invalid or expired');
    }
    const company = await Company.findOne({ _id: user.companyId, status: 'active' }).select('_id').lean();
    if (!company) throw new HttpError(401, 'Account is unavailable or the session has expired');
    companyId = company._id.toString();
  }

  request.auth = {
    userId: user._id.toString(),
    companyId,
    role: user.role,
    tokenVersion: user.tokenVersion,
    workerId: user.workerId?.toString() || null,
    assignedProjectIds: (user.assignedProjectIds || []).map((id) => id.toString()),
  };
  next();
});
