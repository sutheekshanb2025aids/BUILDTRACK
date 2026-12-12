import { z } from 'zod';
import { userCreateSchema, userUpdateSchema } from './authSchemas.js';
import { projectCreateSchema, projectUpdateSchema } from './projectSchemas.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid ObjectId');
const text = (minimum = 1, maximum = 500) => z.string().trim().min(minimum).max(maximum);
const date = z.union([
  z.date(),
  z.string().trim().min(1).refine((value) => {
    if (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(value) || Number.isNaN(Date.parse(value))) return false;
    return new Date(value.slice(0, 10)).toISOString().slice(0, 10) === value.slice(0, 10);
  }, 'Must be a valid ISO date'),
]).transform((value) => new Date(value));
const numeric = z.union([z.number(), z.string().trim().min(1)])
  .transform(Number)
  .refine(Number.isFinite, 'Must be a finite number');
const nonNegative = numeric.refine((value) => value >= 0, 'Must be zero or greater');
const positive = numeric.refine((value) => value > 0, 'Must be greater than zero');
const percentage = numeric.refine((value) => value >= 0 && value <= 100, 'Must be between 0 and 100');
const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const optionalEmail = email.optional();

export const resourceSchemas = {
  companies: {
    create: z.object({
      companyName: text(2, 160),
      email,
      phone: text(1, 40),
      address: text(1, 500),
      registrationNumber: text(1, 100).optional(),
    }).strict(),
    update: z.object({
      companyName: text(2, 160).optional(),
      email: email.optional(),
      phone: text(1, 40).optional(),
      address: text(1, 500).optional(),
      registrationNumber: text(1, 100).optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
  },
  users: {
    create: userCreateSchema,
    update: userUpdateSchema,
  },
  projects: { create: projectCreateSchema, update: projectUpdateSchema },
  workers: {
    create: z.object({
      fullName: text(2, 160),
      email: optionalEmail,
      phone: text(1, 40),
      address: text(1, 500).optional(),
      designation: text(1, 100),
      dailyWage: nonNegative,
      joiningDate: date,
      availabilityStatus: z.enum(['available', 'assigned', 'unavailable']).optional(),
      companyId: objectId.optional(),
    }).strict(),
    update: z.object({
      fullName: text(2, 160).optional(),
      email: optionalEmail,
      phone: text(1, 40).optional(),
      address: text(1, 500).optional(),
      designation: text(1, 100).optional(),
      dailyWage: nonNegative.optional(),
      joiningDate: date.optional(),
      availabilityStatus: z.enum(['available', 'assigned', 'unavailable']).optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
  },
  materials: {
    create: z.object({
      materialName: text(2, 180),
      category: text(1, 100),
      unit: text(1, 40),
      quantity: nonNegative,
      minimumStock: nonNegative,
      unitPrice: nonNegative,
      supplier: objectId.optional(),
      companyId: objectId.optional(),
    }).strict(),
    update: z.object({
      materialName: text(2, 180).optional(),
      category: text(1, 100).optional(),
      unit: text(1, 40).optional(),
      quantity: nonNegative.optional(),
      minimumStock: nonNegative.optional(),
      unitPrice: nonNegative.optional(),
      supplier: objectId.nullable().optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
  },
  expenses: {
    create: z.object({
      expenseTitle: text(2, 180),
      description: text(1, 3000).optional(),
      amount: positive,
      category: z.enum(['materials', 'labor', 'equipment', 'transport', 'permits', 'utilities', 'other']),
      expenseDate: date,
      paymentMethod: z.enum(['cash', 'bank-transfer', 'card', 'cheque', 'other']),
      projectId: objectId,
      companyId: objectId.optional(),
      recordedBy: objectId.optional(),
    }).strict(),
    update: z.object({
      expenseTitle: text(2, 180).optional(),
      description: text(1, 3000).optional(),
      amount: positive.optional(),
      category: z.enum(['materials', 'labor', 'equipment', 'transport', 'permits', 'utilities', 'other']).optional(),
      expenseDate: date.optional(),
      paymentMethod: z.enum(['cash', 'bank-transfer', 'card', 'cheque', 'other']).optional(),
      projectId: objectId.optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
  },
  tasks: {
    create: z.object({
      taskName: text(2, 180),
      description: text(1, 3000).optional(),
      projectId: objectId,
      assignedWorkerIds: z.array(objectId).optional(),
      startDate: date,
      dueDate: date,
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
      status: z.enum(['todo', 'in-progress', 'blocked', 'completed', 'cancelled']).optional(),
      completionPercentage: percentage.optional(),
      companyId: objectId.optional(),
    }).strict().refine((value) => value.dueDate >= value.startDate, {
      path: ['dueDate'],
      message: 'dueDate must be on or after startDate',
    }),
    update: z.object({
      taskName: text(2, 180).optional(),
      description: text(1, 3000).optional(),
      projectId: objectId.optional(),
      assignedWorkerIds: z.array(objectId).optional(),
      startDate: date.optional(),
      dueDate: date.optional(),
      priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
      status: z.enum(['todo', 'in-progress', 'blocked', 'completed', 'cancelled']).optional(),
      completionPercentage: percentage.optional(),
    }).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required'),
  },
};

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  sortBy: z.string().trim().max(40).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  companyId: objectId.optional(),
  status: z.string().trim().max(40).optional(),
  role: z.enum(['SUPER_ADMIN', 'COMPANY_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'ACCOUNTANT', 'WORKER']).optional(),
  category: z.string().trim().max(100).optional(),
  availabilityStatus: z.string().trim().max(40).optional(),
  priority: z.string().trim().max(40).optional(),
  projectId: objectId.optional(),
}).strip();

export const objectIdSchema = objectId;
