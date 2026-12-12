import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

const allowedOrigin = new URL(env.CLIENT_ORIGIN).origin;

export function requireSameOrigin(request, _response, next) {
  const origin = request.get('origin');
  let actualOrigin;
  try {
    actualOrigin = origin ? new URL(origin).origin : '';
  } catch {
    actualOrigin = '';
  }

  if (actualOrigin !== allowedOrigin) {
    return next(new HttpError(403, 'Request origin is not allowed'));
  }
  return next();
}
