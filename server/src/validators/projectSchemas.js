import { z } from 'zod';
import { passwordSchema } from './authSchemas.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid ObjectId');
const text = (minimum, maximum) => z.string().trim().min(minimum).max(maximum);
const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const phone = z.string()
  .trim()
  .min(7)
  .max(40)
  .regex(/^\+?[0-9()\-\s.]+$/, 'Enter a valid phone number')
  .refine((value) => {
    const digits = value.replace(/\D/g, '');
    return digits.length >= 7 && digits.length <= 15;
  }, 'Phone number must contain between 7 and 15 digits');
const date = z.string().trim().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) return false;
  return new Date(value).toISOString().slice(0, 10) === value;
}, 'Must be a valid ISO date').transform((value) => new Date(`${value}T00:00:00.000Z`));
const amount = z.union([z.number(), z.string().trim().min(1)])
  .transform(Number)
  .refine(Number.isFinite, 'Must be a finite number')
  .refine((value) => value >= 0, 'Must be zero or greater');
const progress = z.union([z.number(), z.string().trim().min(1)])
  .transform(Number)
  .refine(Number.isFinite, 'Must be a finite number')
  .refine((value) => value >= 0 && value <= 100, 'Progress must be between 0 and 100');

export const projectTypes = [
  'residential',
  'commercial',
  'industrial',
  'infrastructure',
  'renovation',
  'other',
];
export const projectPriorities = ['low', 'medium', 'high', 'critical'];
export const projectStatuses = ['planning', 'active', 'on-hold', 'completed', 'cancelled'];

const dateRange = (value) => value.expectedEndDate >= value.startDate;

export const projectManagerCreateSchema = z.object({
  fullName: text(2, 160),
  email,
  phone,
  password: passwordSchema,
  confirmPassword: passwordSchema,
}).strict().refine((value) => value.password === value.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match',
});

export const projectCreateSchema = z.object({
  projectName: text(2, 180),
  projectCode: text(1, 60).transform((value) => value.toUpperCase()),
  description: text(1, 5000),
  clientName: text(2, 180),
  clientEmail: email,
  clientPhone: phone,
  location: text(1, 500),
  address: text(1, 500),
  projectType: z.enum(projectTypes),
  contractAmount: amount,
  budget: amount,
  startDate: date,
  expectedEndDate: date,
  projectManagerId: objectId.optional(),
  priority: z.enum(projectPriorities),
  status: z.enum(projectStatuses),
  progress: progress.default(0),
}).strict().refine(dateRange, {
  path: ['expectedEndDate'],
  message: 'Expected completion must be on or after the project start date',
});

export const projectUpdateSchema = z.object({
  projectName: text(2, 180).optional(),
  projectCode: text(1, 60).transform((value) => value.toUpperCase()).optional(),
  description: text(1, 5000).optional(),
  clientName: text(2, 180).optional(),
  clientEmail: email.optional(),
  clientPhone: phone.optional(),
  location: text(1, 500).optional(),
  address: text(1, 500).optional(),
  projectType: z.enum(projectTypes).optional(),
  contractAmount: amount.optional(),
  budget: amount.optional(),
  startDate: date.optional(),
  expectedEndDate: date.optional(),
  actualEndDate: date.optional(),
  projectManagerId: objectId.optional(),
  priority: z.enum(projectPriorities).optional(),
  status: z.enum(projectStatuses).optional(),
  progress: progress.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const projectProgressSchema = z.object({
  progress,
}).strict();

export const projectTeamMemberSchema = z.object({
  userId: objectId,
}).strict();

export const projectListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(projectStatuses).optional(),
  projectType: z.enum(projectTypes).optional(),
  priority: z.enum(projectPriorities).optional(),
  projectManagerId: objectId.optional(),
  sortBy: z.enum(['createdAt', 'startDate', 'expectedEndDate', 'budget', 'projectName', 'projectCode', 'progress']).optional(),
  sort: z.enum(['newest', 'oldest', 'budget', 'completionDate']).optional(),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  companyId: objectId.optional(),
}).strip();

export const projectIdParamsSchema = z.object({ id: objectId });
export const projectTeamParamsSchema = z.object({ id: objectId, userId: objectId });
