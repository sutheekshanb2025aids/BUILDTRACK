import { Router } from 'express';
import { projectController } from '../controllers/projectController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requirePermission } from '../middlewares/authorizePermission.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import {
  projectCreateSchema,
  projectIdParamsSchema,
  projectListQuerySchema,
  projectManagerCreateSchema,
  projectProgressSchema,
  projectTeamMemberSchema,
  projectTeamParamsSchema,
  projectUpdateSchema,
} from '../validators/projectSchemas.js';

const router = Router();

router.use(authenticate);
router.get(
  '/summary',
  requirePermission('projects:read'),
  validateRequest({ query: projectListQuerySchema }),
  projectController.summary,
);
router.get(
  '/managers',
  requirePermission('projects:read'),
  validateRequest({ query: projectListQuerySchema }),
  projectController.managers,
);
router.post(
  '/managers',
  requirePermission('users:create'),
  validateRequest({ body: projectManagerCreateSchema }),
  projectController.createManager,
);
router.get(
  '/',
  requirePermission('projects:read'),
  validateRequest({ query: projectListQuerySchema }),
  projectController.list,
);
router.post(
  '/',
  requirePermission('projects:create'),
  validateRequest({ body: projectCreateSchema }),
  projectController.create,
);
router.get(
  '/:id/team/eligible',
  requirePermission('projects:read'),
  validateRequest({ params: projectIdParamsSchema, query: projectListQuerySchema }),
  projectController.eligibleTeamMembers,
);
router.get(
  '/:id/team',
  requirePermission('projects:read'),
  validateRequest({ params: projectIdParamsSchema, query: projectListQuerySchema }),
  projectController.team,
);
router.post(
  '/:id/team',
  requirePermission('projects:team:manage'),
  validateRequest({ params: projectIdParamsSchema, query: projectListQuerySchema, body: projectTeamMemberSchema }),
  projectController.addTeamMember,
);
router.delete(
  '/:id/team/:userId',
  requirePermission('projects:team:manage'),
  validateRequest({ params: projectTeamParamsSchema, query: projectListQuerySchema }),
  projectController.removeTeamMember,
);
router.patch(
  '/:id/progress',
  requirePermission('projects:update'),
  validateRequest({ params: projectIdParamsSchema, query: projectListQuerySchema, body: projectProgressSchema }),
  projectController.updateProgress,
);
router.get(
  '/:id',
  requirePermission('projects:read'),
  validateRequest({ params: projectIdParamsSchema, query: projectListQuerySchema }),
  projectController.getById,
);
router.put(
  '/:id',
  requirePermission('projects:update'),
  validateRequest({ params: projectIdParamsSchema, query: projectListQuerySchema, body: projectUpdateSchema }),
  projectController.update,
);
router.delete(
  '/:id',
  requirePermission('projects:delete'),
  validateRequest({ params: projectIdParamsSchema, query: projectListQuerySchema }),
  projectController.remove,
);

export default router;
