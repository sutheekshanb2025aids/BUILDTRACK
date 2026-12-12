import { HttpError } from '../utils/httpError.js';

export function errorHandler(error, _request, response, _next) {
  let statusCode = error.statusCode || error.status || 500;
  let message = error.message || 'Internal server error';
  let details = error.details;

  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = 'Database validation failed';
    details = Object.values(error.errors).map(({ path, message: issueMessage }) => ({
      path,
      message: issueMessage,
    }));
  } else if (error.name === 'CastError') {
    statusCode = 400;
    message = `Invalid value for ${error.path}`;
    details = undefined;
  } else if (error.code === 11000) {
    statusCode = 409;
    message = 'A record with the same unique value already exists';
    details = undefined;
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON request body';
    details = undefined;
  }

  if (statusCode >= 500 && !(error instanceof HttpError)) {
    console.error(`${error.name || 'Error'}: ${error.message || 'Internal server error'}`);
    message = 'Internal server error';
    details = undefined;
  }

  const body = {
    success: false,
    message,
    data: null,
  };
  if (details) body.errors = details;
  response.status(statusCode).json(body);
}
