import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const auditLogSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
  eventType: {
    type: String,
    required: true,
    enum: [
      'LOGIN_SUCCESS',
      'LOGIN_FAILURE',
      'LOGOUT',
      'PASSWORD_CHANGED',
      'PASSWORD_RESET_REQUEST',
      'PASSWORD_RESET',
      'REFRESH_TOKEN_REUSE',
      'USER_ROLE_CHANGED',
      'ACCOUNT_DISABLED',
      'UNAUTHORIZED_ACCESS',
      'REGISTRATION_SUCCESS',
      'PLATFORM_ACCESS',
      'PROJECT_CREATED',
      'PROJECT_UPDATED',
      'PROJECT_DELETED',
      'PROJECT_PROGRESS_UPDATED',
      'PROJECT_TEAM_MEMBER_ASSIGNED',
      'PROJECT_TEAM_MEMBER_REMOVED',
    ],
    index: true,
  },
  occurredAt: { type: Date, required: true, default: Date.now, index: true },
  resourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  requestId: { type: String, required: true, maxlength: 64 },
  ipAddress: { type: String, maxlength: 64 },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, modelOptions);

auditLogSchema.index({ companyId: 1, occurredAt: -1 });
auditLogSchema.index({ userId: 1, occurredAt: -1 });

export default mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
