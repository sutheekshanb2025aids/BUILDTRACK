import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const materialSchema = new mongoose.Schema({
  materialName: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  category: { type: String, required: true, trim: true, maxlength: 100 },
  unit: { type: String, required: true, trim: true, maxlength: 40 },
  quantity: { type: Number, required: true, min: 0 },
  minimumStock: { type: Number, required: true, min: 0 },
  unitPrice: { type: Number, required: true, min: 0 },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier' },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
}, modelOptions);

materialSchema.index({ companyId: 1, materialName: 1 });
materialSchema.index({ companyId: 1, category: 1 });

export default mongoose.models.Material || mongoose.model('Material', materialSchema);
