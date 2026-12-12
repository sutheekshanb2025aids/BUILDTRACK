import { z } from 'zod';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Must be a valid ObjectId');

export const platformIdParams = z.object({ id: objectId }).strict();
export const platformListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();
export const companyStatusBody = z.object({
  status: z.enum(['active', 'inactive', 'suspended']),
}).strict();
