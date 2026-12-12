import mongoose from 'mongoose';
import { modelOptions, serializeSafeUser } from './modelOptions.js';

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false, minlength: 20 },
  phone: { type: String, trim: true, maxlength: 40 },
  role: {
    type: String,
    required: true,
    enum: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'ACCOUNTANT', 'WORKER'],
  },
  companyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required() { return this.role !== 'SUPER_ADMIN'; },
  },
  workerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Worker',
    required() { return this.role === 'WORKER'; },
  },
  assignedProjectIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Project' }],
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },
  lastLogin: { type: Date },
  tokenVersion: { type: Number, min: 0, default: 0, select: false },
}, {
  ...modelOptions,
  toJSON: { transform: serializeSafeUser },
  toObject: { transform: serializeSafeUser },
});

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ companyId: 1, role: 1, status: 1 });
userSchema.index({ companyId: 1, assignedProjectIds: 1, status: 1 });
userSchema.index(
  { role: 1 },
  { unique: true, partialFilterExpression: { role: 'SUPER_ADMIN' } },
);

export default mongoose.models.User || mongoose.model('User', userSchema);
