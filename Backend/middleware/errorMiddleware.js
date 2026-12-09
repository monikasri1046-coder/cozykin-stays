import { AppError, sendError } from '../utils/apiResponse.js';
import { env } from '../config/environment.js';

export function notFoundHandler(req, res) {
  return sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`);
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.message, err.details);
  }

  if (err?.code === 'LIMIT_FILE_SIZE') {
    return sendError(res, 400, 'Uploaded file exceeds the maximum allowed size (5 MB).');
  }

  // Oracle ORA-00001: unique constraint violated
  if (err?.errorNum === 1) {
    return sendError(res, 409, 'A record with these unique details already exists.');
  }

  console.error('Unhandled API Error:', err);
  return sendError(
    res,
    err.statusCode || 500,
    env.isProd ? 'Internal server error.' : err.message || 'Internal server error.'
  );
}
