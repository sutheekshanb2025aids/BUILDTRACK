import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const taskSchema = new mongoose.Schema({
  taskName: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 3000 },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  assignedWorkerIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Worker' }],
  startDate: { type: Date, required: true },
  dueDate: {
    type: Date,
    required: true,
    validate: {
      validator(value) { return !this.startDate || value >= this.startDate; },
      message: 'dueDate must be on or after startDate',
    },
  },
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  status: { type: String, enum: ['todo', 'in-progress', 'blocked', 'completed', 'cancelled'], default: 'todo' },
  completionPercentage: { type: Number, min: 0, max: 100, default: 0 },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
}, modelOptions);

taskSchema.index({ companyId: 1, projectId: 1, status: 1 });
taskSchema.index({ companyId: 1, dueDate: 1, priority: -1 });
taskSchema.index({ companyId: 1, taskName: 'text', description: 'text' });

export default mongoose.models.Task || mongoose.model('Task', taskSchema);
