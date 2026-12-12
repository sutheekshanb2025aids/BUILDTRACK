import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import {
  Company,
  PasswordResetToken,
  RefreshSession,
  User,
} from '../models/index.js';
import { HttpError } from '../utils/httpError.js';
import {
  createAccessToken,
  createFamilyId,
  createOpaqueToken,
  getPasswordResetExpiration,
  getRefreshExpiration,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from './authCrypto.js';
import { emailService } from './emailService.js';
import { recordAudit } from './auditService.js';
import { withMongoTransaction } from './transactionService.js';

const genericLoginFailure = 'Email or password is incorrect';
const genericResetResponse = 'If an active account matches that email, password reset instructions will be sent.';
const dummyPasswordHash = hashPassword('BuildTrack-Dummy-Password-Not-A-Real-Account-1!');

function publicUser(user) {
  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    companyId: user.companyId?.toString() || null,
    phone: user.phone || null,
    workerId: user.workerId?.toString() || null,
  };
}

function accessTokenFor(user) {
  return createAccessToken(user);
}

async function createRefreshSession(user, request, {
  familyId = createFamilyId(),
  session,
} = {}) {
  const token = createOpaqueToken();
  const now = new Date();
  const { expiresAt, purgeAt } = getRefreshExpiration(now);
  const id = new mongoose.Types.ObjectId();
  const payload = {
    _id: id,
    userId: user._id,
    companyId: user.companyId || null,
    tokenHash: hashOpaqueToken(token),
    familyId,
    tokenVersion: user.tokenVersion ?? 0,
    expiresAt,
    purgeAt,
    lastUsedAt: now,
    userAgent: request.get('user-agent')?.slice(0, 500),
    ipAddress: request.ip?.slice(0, 64),
  };
  const [record] = await RefreshSession.create(
    [payload],
    session ? { session } : undefined,
  );
  return { token, record };
}

async function createTokenPair(user, request, options = {}) {
  const access = accessTokenFor(user);
  const refresh = await createRefreshSession(user, request, options);
  return {
    user: publicUser(user),
    accessToken: access.token,
    accessTokenExpiresAt: access.expiresAt,
    refreshToken: refresh.token,
  };
}

async function activeCompanyFor(user) {
  if (user.role === 'SUPER_ADMIN') return true;
  return Boolean(await Company.exists({ _id: user.companyId, status: 'active' }));
}

export const authService = {
  async register(input, request) {
    const passwordHash = await hashPassword(input.password);
    return withMongoTransaction(async (session) => {
      const companyId = new mongoose.Types.ObjectId();
      const [company] = await Company.create([{
        _id: companyId,
        companyName: input.companyName,
        email: input.email,
        phone: input.phone,
        address: input.address,
        registrationNumber: input.registrationNumber,
        status: 'active',
      }], { session });
      const [user] = await User.create([{
        fullName: input.fullName,
        email: input.email,
        passwordHash,
        phone: input.phone,
        role: 'COMPANY_ADMIN',
        companyId,
        status: 'active',
        tokenVersion: 0,
      }], { session });

      const result = await createTokenPair(user, request, { session });
      await recordAudit(request, 'REGISTRATION_SUCCESS', {
        userId: user._id,
        companyId: company._id,
        metadata: { role: user.role },
        session,
      });
      return { ...result, companyId: company._id.toString() };
    });
  },

  async login({ email, password }, request) {
    const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');
    const passwordMatches = await verifyPassword(
      password,
      user?.passwordHash || await dummyPasswordHash,
    );
    const accountAvailable = user
      && user.status === 'active'
      && await activeCompanyFor(user);

    if (!user || !passwordMatches || !accountAvailable) {
      await recordAudit(request, 'LOGIN_FAILURE', {
        userId: user?._id || null,
        companyId: user?.companyId || null,
        metadata: {
          emailHash: createHash('sha256').update(email).digest('hex'),
        },
      });
      throw new HttpError(401, genericLoginFailure);
    }

    user.lastLogin = new Date();
    await user.save();
    const result = await createTokenPair(user, request);
    await recordAudit(request, 'LOGIN_SUCCESS', {
      userId: user._id,
      companyId: user.companyId || null,
      metadata: { role: user.role },
    });
    return result;
  },

  async refresh(rawToken, request) {
    if (!rawToken) throw new HttpError(401, 'Refresh session is unavailable');
    const tokenHash = hashOpaqueToken(rawToken);
    const previous = await RefreshSession.findOne({ tokenHash }).select('+tokenHash');
    const now = new Date();
    if (!previous) throw new HttpError(401, 'Refresh session is invalid or expired');

    if (previous.revokedAt) {
      if (previous.replacedBySessionId) {
        await RefreshSession.updateMany(
          { familyId: previous.familyId, revokedAt: null },
          { $set: { revokedAt: now } },
        );
        await recordAudit(request, 'REFRESH_TOKEN_REUSE', {
          userId: previous.userId,
          companyId: previous.companyId,
          resourceId: previous._id,
        });
      }
      throw new HttpError(401, 'Refresh session is invalid or expired');
    }

    if (previous.expiresAt <= now) {
      await RefreshSession.updateOne({ _id: previous._id, revokedAt: null }, { $set: { revokedAt: now } });
      throw new HttpError(401, 'Refresh session is invalid or expired');
    }

    const user = await User.findById(previous.userId).select('+tokenVersion');
    if (
      !user
      || user.status !== 'active'
      || user.tokenVersion !== previous.tokenVersion
      || (user.companyId?.toString() || null) !== (previous.companyId?.toString() || null)
      || !await activeCompanyFor(user)
    ) {
      await RefreshSession.updateOne({ _id: previous._id }, { $set: { revokedAt: now } });
      throw new HttpError(401, 'Refresh session is invalid or expired');
    }

    const next = await createRefreshSession(user, request, { familyId: previous.familyId });
    const claimed = await RefreshSession.findOneAndUpdate(
      { _id: previous._id, revokedAt: null, expiresAt: { $gt: now } },
      {
        $set: {
          revokedAt: now,
          replacedBySessionId: next.record._id,
          lastUsedAt: now,
        },
      },
      { returnDocument: 'after' },
    );

    if (!claimed) {
      await RefreshSession.deleteOne({ _id: next.record._id });
      const latest = await RefreshSession.findById(previous._id);
      if (latest?.replacedBySessionId) {
        await RefreshSession.updateMany(
          { familyId: previous.familyId, revokedAt: null },
          { $set: { revokedAt: new Date() } },
        );
        await recordAudit(request, 'REFRESH_TOKEN_REUSE', {
          userId: previous.userId,
          companyId: previous.companyId,
          resourceId: previous._id,
        });
      }
      throw new HttpError(401, 'Refresh session is invalid or expired');
    }

    const access = accessTokenFor(user);
    return {
      user: publicUser(user),
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken: next.token,
    };
  },

  async logout(rawToken, request) {
    let userId = request.auth?.userId || null;
    let companyId = request.auth?.companyId || null;
    if (rawToken) {
      const session = await RefreshSession.findOne({ tokenHash: hashOpaqueToken(rawToken) });
      if (session) {
        userId = session.userId;
        companyId = session.companyId;
        await RefreshSession.updateOne(
          { _id: session._id, revokedAt: null },
          { $set: { revokedAt: new Date(), lastUsedAt: new Date() } },
        );
      }
    }
    await recordAudit(request, 'LOGOUT', { userId, companyId });
  },

  async logoutAll(request) {
    const now = new Date();
    await withMongoTransaction(async (session) => {
      await User.updateOne(
        { _id: request.auth.userId },
        { $inc: { tokenVersion: 1 } },
        { session },
      );
      await RefreshSession.updateMany(
        { userId: request.auth.userId, revokedAt: null },
        { $set: { revokedAt: now } },
        { session },
      );
      await recordAudit(request, 'LOGOUT', {
        userId: request.auth.userId,
        companyId: request.auth.companyId,
        metadata: { allDevices: true },
        session,
      });
    });
  },

  async getCurrentUser(userId) {
    const user = await User.findById(userId).lean();
    if (!user) throw new HttpError(404, 'User not found');
    return publicUser(user);
  },

  async changePassword({ currentPassword, newPassword }, request) {
    const user = await User.findById(request.auth.userId).select('+passwordHash +tokenVersion');
    if (!user || !await verifyPassword(currentPassword, user.passwordHash)) {
      throw new HttpError(400, 'Current password is incorrect');
    }
    const passwordHash = await hashPassword(newPassword);
    const now = new Date();

    await withMongoTransaction(async (session) => {
      const updated = await User.updateOne(
        { _id: user._id, tokenVersion: user.tokenVersion },
        { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
        { session },
      );
      if (updated.modifiedCount !== 1) {
        throw new HttpError(409, 'Password changed in another session; sign in and try again');
      }
      await RefreshSession.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: now } },
        { session },
      );
      await PasswordResetToken.updateMany(
        { userId: user._id, consumedAt: null },
        { $set: { consumedAt: now } },
        { session },
      );
      await recordAudit(request, 'PASSWORD_CHANGED', {
        userId: user._id,
        companyId: user.companyId || null,
        session,
      });
    });
  },

  async forgotPassword(email, request) {
    const user = await User.findOne({ email }).select('+tokenVersion');
    await recordAudit(request, 'PASSWORD_RESET_REQUEST', {
      userId: user?._id || null,
      companyId: user?.companyId || null,
      metadata: { emailHash: createHash('sha256').update(email).digest('hex') },
    });
    if (!user || user.status !== 'active' || !await activeCompanyFor(user)) {
      return genericResetResponse;
    }

    const now = new Date();
    await PasswordResetToken.updateMany(
      { userId: user._id, consumedAt: null },
      { $set: { consumedAt: now } },
    );
    const token = createOpaqueToken();
    const tokenRecord = await PasswordResetToken.create({
      userId: user._id,
      companyId: user.companyId || null,
      tokenHash: hashOpaqueToken(token),
      expiresAt: getPasswordResetExpiration(now),
    });
    try {
      await emailService.sendPasswordReset({ to: user.email, token });
    } catch {
      await PasswordResetToken.updateOne(
        { _id: tokenRecord._id, consumedAt: null },
        { $set: { consumedAt: new Date() } },
      );
      console.error('Password reset delivery failed; check the configured email service.');
    }
    return genericResetResponse;
  },

  async resetPassword({ token, newPassword }, request) {
    const tokenHash = hashOpaqueToken(token);
    const passwordHash = await hashPassword(newPassword);
    const now = new Date();

    await withMongoTransaction(async (session) => {
      const reset = await PasswordResetToken.findOne({
        tokenHash,
        consumedAt: null,
        expiresAt: { $gt: now },
      }).session(session);
      if (!reset) throw new HttpError(400, 'Reset token is invalid or expired');

      const user = await User.findById(reset.userId).select('+tokenVersion').session(session);
      if (
        !user
        || user.status !== 'active'
        || (user.companyId?.toString() || null) !== (reset.companyId?.toString() || null)
        || !await activeCompanyFor(user)
      ) {
        throw new HttpError(400, 'Reset token is invalid or expired');
      }

      const claimed = await PasswordResetToken.updateOne(
        { _id: reset._id, consumedAt: null, expiresAt: { $gt: now } },
        { $set: { consumedAt: now } },
        { session },
      );
      if (claimed.modifiedCount !== 1) throw new HttpError(400, 'Reset token is invalid or expired');
      await PasswordResetToken.updateMany(
        { userId: user._id, consumedAt: null },
        { $set: { consumedAt: now } },
        { session },
      );

      const updated = await User.updateOne(
        { _id: user._id, tokenVersion: user.tokenVersion },
        { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
        { session },
      );
      if (updated.modifiedCount !== 1) throw new HttpError(400, 'Reset token is invalid or expired');
      await RefreshSession.updateMany(
        { userId: user._id, revokedAt: null },
        { $set: { revokedAt: now } },
        { session },
      );
      await recordAudit(request, 'PASSWORD_RESET', {
        userId: user._id,
        companyId: user.companyId || null,
        resourceId: reset._id,
        session,
      });
    });
  },
};

export { genericLoginFailure, genericResetResponse };
