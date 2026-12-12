import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { durationToMilliseconds } from '../utils/duration.js';

const bcryptRounds = 12;

export function hashPassword(password) {
  return bcrypt.hash(password, bcryptRounds);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

export function createOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

export function hashOpaqueToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function createFamilyId() {
  return randomUUID();
}

export function createAccessToken(user) {
  const companyId = user.companyId ? user.companyId.toString() : null;
  const tokenVersion = user.tokenVersion ?? 0;
  const token = jwt.sign({
    userId: user._id.toString(),
    companyId,
    role: user.role,
    tokenVersion,
  }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });

  return {
    token,
    expiresAt: new Date(Date.now() + durationToMilliseconds(env.JWT_ACCESS_EXPIRES_IN)).toISOString(),
  };
}

export function getRefreshExpiration(from = new Date()) {
  const expiresAt = new Date(from.getTime() + durationToMilliseconds(env.JWT_REFRESH_EXPIRES_IN));
  const purgeAt = new Date(expiresAt.getTime() + 30 * 24 * 60 * 60 * 1000);
  return { expiresAt, purgeAt };
}

export function getPasswordResetExpiration(from = new Date()) {
  return new Date(from.getTime() + durationToMilliseconds(env.PASSWORD_RESET_EXPIRES_IN));
}
