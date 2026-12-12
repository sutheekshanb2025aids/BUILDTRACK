import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/httpError.js';

export function validateRequest({ body, query, params } = {}) {
  return asyncHandler(async (request, _response, next) => {
    const validated = {};

    for (const [part, schema] of Object.entries({ body, query, params })) {
      if (!schema) continue;
      const result = schema.safeParse(request[part]);
      if (!result.success) {
        throw new HttpError(400, 'Request validation failed', result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })));
      }
      validated[part] = result.data;
    }

    request.validated = validated;
    next();
  });
}
