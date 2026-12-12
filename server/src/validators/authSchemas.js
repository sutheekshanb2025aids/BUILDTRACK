import { z } from 'zod';

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
export const passwordSchema = z.string()
  .min(10)
  .max(128)
  .regex(/[A-Z]/, 'Must include an uppercase letter')
  .regex(/[a-z]/, 'Must include a lowercase letter')
  .regex(/\d/, 'Must include a number')
  .regex(/[^A-Za-z0-9]/, 'Must include a special character');
const phone = z.string().trim().min(7).max(40);

export const registerSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  address: z.string().trim().min(1).max(500),
  registrationNumber: z.string().trim().min(1).max(100).optional(),
  fullName: z.string().trim().min(2).max(160),
  email,
  phone,
  password: passwordSchema,
}).strict();

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
}).strict();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordSchema,
}).strict().refine(
  (value) => value.currentPassword !== value.newPassword,
  { path: ['newPassword'], message: 'New password must differ from current password' },
);

export const forgotPasswordSchema = z.object({ email }).strict();

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(256),
  newPassword: passwordSchema,
}).strict();

export const userCreateSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email,
  password: passwordSchema,
  phone: phone.optional(),
  role: z.enum(['COMPANY_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'ACCOUNTANT', 'WORKER']),
  workerId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  assignedProjectIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
}).strict();

export const userUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  email: email.optional(),
  phone: phone.optional(),
  role: z.enum(['COMPANY_ADMIN', 'PROJECT_MANAGER', 'SITE_ENGINEER', 'ACCOUNTANT', 'WORKER']).optional(),
  workerId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  assignedProjectIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
}).strict().refine(
  (value) => Object.keys(value).length > 0,
  'At least one field is required',
);
