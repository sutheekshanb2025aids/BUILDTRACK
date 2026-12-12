import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const workerSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, required: true, trim: true, maxlength: 40 },
  address: { type: String, trim: true, maxlength: 500 },
  designation: { type: String, required: true, trim: true, maxlength: 100 },
  dailyWage: { type: Number, required: true, min: 0 },
  joiningDate: { type: Date, required: true },
  availabilityStatus: { type: String, enum: ['available', 'assigned', 'unavailable'], default: 'available' },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
}, modelOptions);

workerSchema.index(
  { companyId: 1, email: 1 },
  { unique: true, partialFilterExpression: { email: { $type: 'string' } } },
);
workerSchema.index({ companyId: 1, availabilityStatus: 1 });
workerSchema.index({ companyId: 1, fullName: 'text', designation: 'text' });

export default mongoose.models.Worker || mongoose.model('Worker', workerSchema);
