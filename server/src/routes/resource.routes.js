import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middlewares/authenticate.js';
import { requirePermission } from '../middlewares/authorizePermission.js';
import { createResourceController } from '../controllers/resourceController.js';
import { validateRequest } from '../middlewares/validateRequest.js';
import { resources } from '../config/resources.js';
import { listQuerySchema, objectIdSchema, resourceSchemas } from '../validators/resourceSchemas.js';

export function createResourceRouter(resourceName) {
  const router = Router();
  const controller = createResourceController(resourceName);
  const schema = resourceSchemas[resourceName];
  const permissionResource = resources[resourceName].permissionResource;
  const idParams = z.object({ id: objectIdSchema });

  router.use(authenticate);
  router.get(
    '/',
    requirePermission(`${permissionResource}:read`),
    validateRequest({ query: listQuerySchema }),
    controller.list,
  );
  router.post(
    '/',
    requirePermission(`${permissionResource}:create`),
    validateRequest({ body: schema.create }),
    controller.create,
  );
  router.get(
    '/:id',
    requirePermission(`${permissionResource}:read`),
    validateRequest({ params: idParams, query: listQuerySchema }),
    controller.getById,
  );
  router.put(
    '/:id',
    requirePermission(`${permissionResource}:update`),
    validateRequest({ params: idParams, query: listQuerySchema, body: schema.update }),
    controller.update,
  );
  router.delete(
    '/:id',
    requirePermission(`${permissionResource}:delete`),
    validateRequest({ params: idParams, query: listQuerySchema }),
    controller.remove,
  );

  return router;
}
