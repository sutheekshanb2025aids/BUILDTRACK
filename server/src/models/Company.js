import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const companySchema = new mongoose.Schema({
  companyName: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, required: true, trim: true, maxlength: 40 },
  address: { type: String, required: true, trim: true, maxlength: 500 },
  registrationNumber: { type: String, trim: true, maxlength: 100 },
  status: { type: String, enum: ['active', 'inactive', 'suspended'], default: 'active' },
}, modelOptions);

companySchema.index({ email: 1 }, { unique: true });
companySchema.index(
  { registrationNumber: 1 },
  { unique: true, partialFilterExpression: { registrationNumber: { $type: 'string' } } },
);

export default mongoose.models.Company || mongoose.model('Company', companySchema);
