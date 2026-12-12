import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const refreshSessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
  tokenHash: { type: String, required: true, select: false },
  familyId: { type: String, required: true, index: true },
  tokenVersion: { type: Number, required: true },
  expiresAt: { type: Date, required: true },
  purgeAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  replacedBySessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'RefreshSession', default: null },
  lastUsedAt: { type: Date, default: null },
  userAgent: { type: String, maxlength: 500 },
  ipAddress: { type: String, maxlength: 64 },
}, modelOptions);

refreshSessionSchema.index({ tokenHash: 1 }, { unique: true });
refreshSessionSchema.index({ userId: 1, revokedAt: 1 });
refreshSessionSchema.index({ familyId: 1, revokedAt: 1 });
refreshSessionSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.RefreshSession
  || mongoose.model('RefreshSession', refreshSessionSchema);
