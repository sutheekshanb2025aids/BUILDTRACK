import mongoose from 'mongoose';
import { modelOptions } from './modelOptions.js';

const expenseSchema = new mongoose.Schema({
  expenseTitle: { type: String, required: true, trim: true, minlength: 2, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 3000 },
  amount: { type: Number, required: true, min: 0.01 },
  category: {
    type: String,
    required: true,
    enum: ['materials', 'labor', 'equipment', 'transport', 'permits', 'utilities', 'other'],
  },
  expenseDate: { type: Date, required: true },
  paymentMethod: {
    type: String,
    required: true,
    enum: ['cash', 'bank-transfer', 'card', 'cheque', 'other'],
  },
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, modelOptions);

expenseSchema.index({ companyId:  1, expenseDate: -1 });
expenseSchema.index({ companyId: 1, projectId: 1, expenseDate: -1 });
expenseSchema.index({ companyId: 1, category: 1 });
expenseSchema.index({ companyId: 1, expenseTitle: 'text', description: 'text' });

export default mongoose.models.Expense || mongoose.model('Expense', expenseSchema);
