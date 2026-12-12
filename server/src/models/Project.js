import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const projectSchema = new mongoose.Schema({
  projectName: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  projectCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  clientName: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  clientEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  clientPhone: { type: String, required: true, trim: true, maxlength: 40 },
  location: { type: String, required: true, trim: true, maxlength: 500 },
  address: { type: String, required: true, trim: true, maxlength: 500 },
  projectType: {
    type: String,
    required: true,
    enum: ['residential', 'commercial', 'industrial', 'infrastructure', 'renovation', 'other'],
  },
  startDate: { type: Date, required: true },
  expectedEndDate: {
    type: Date,
    required: true,
    validate: {
      validator(value) { return !this.startDate || value >= this.startDate; },
      message: 'expectedEndDate must be on or after startDate',
    },
  },
  actualEndDate: {
    type: Date,
    validate: {
      validator(value) { return !value || !this.startDate || value >= this.startDate; },
      message: 'actualEndDate must be on or after startDate',
    },
  },
  contractAmount: { type: Number, required: true, min: 0 },
  budget: { type: Number, required: true, min: 0 },
  priority: { type: String, required: true, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
  status: { type: String, enum: ['planning', 'active', 'on-hold', 'completed', 'cancelled'], default: 'planning' },
  progress: { type: Number, min: 0, max: 100, default: 0 },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  projectManagerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, modelOptions);

projectSchema.index({ companyId: 1, projectCode: 1 }, { unique: true });
projectSchema.index({ companyId: 1, status: 1, startDate: -1 });
projectSchema.index({
  companyId: 1,
  projectName: 'text',
  projectCode: 'text',
  clientName: 'text',
  location: 'text',
});

export default mongoose.models.Project || mongoose.model('Project', projectSchema);
