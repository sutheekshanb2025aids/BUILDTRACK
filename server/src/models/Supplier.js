import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const supplierSchema = new mongoose.Schema({
  supplierName: { type: String, required: true, trim: true, minlength: 2, maxlength: 160 },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 40 },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
}, modelOptions);

supplierSchema.index({ companyId: 1, supplierName: 1 });

export default mongoose.models.Supplier || mongoose.model('Supplier', supplierSchema);
