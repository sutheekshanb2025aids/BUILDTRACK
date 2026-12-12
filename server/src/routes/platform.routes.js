import { Router } from 'express';
import { platformController } from '../controllers/platformController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requirePermission } from '../middlewares/authorizePermission.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import {
  companyStatusBody,
  platformIdParams,
  platformListQuery,
} from '../validators/platformSchemas.js';

const router = Router();

router.use(authenticate);
router.get(
  '/companies',
  requirePermission('platform:companies:read'),
  validateRequest({ query: platformListQuery }),
  platformController.listCompanies,
);
router.get(
  '/companies/:id',
  requirePermission('platform:companies:read'),
  validateRequest({ params: platformIdParams }),
  platformController.getCompany,
);
router.patch(
  '/companies/:id/status',
  requirePermission('platform:companies:update'),
  validateRequest({ params: platformIdParams, body: companyStatusBody }),
  platformController.updateCompanyStatus,
);
router.get(
  '/companies/:id/users',
  requirePermission('platform:users:manage'),
  validateRequest({ params: platformIdParams, query: platformListQuery }),
  platformController.listCompanyUsers,
);

export default router;
