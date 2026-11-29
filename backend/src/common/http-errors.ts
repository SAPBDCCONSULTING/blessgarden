import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * One consistent error shape for the whole API (BRD 22):
 *   { error: { code, message, details? } }
 */
export class ApiException extends HttpException {
  code: string;
  details?: unknown;

  constructor(status: HttpStatus, code: string, message: string, details?: unknown) {
    super({ code, message, details }, status);
    this.code = code;
    this.details = details;
  }
}

export const ApiError = {
  badRequest: (message: string, details?: unknown) =>
    new ApiException(HttpStatus.BAD_REQUEST, 'BAD_REQUEST', message, details),
  unauthorized: (message = 'Please sign in to continue.') =>
    new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHORIZED', message),
  forbidden: (message = 'You do not have permission to do that.') =>
    new ApiException(HttpStatus.FORBIDDEN, 'FORBIDDEN', message),
  notFound: (what: string) =>
    new ApiException(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} was not found.`),
  gone: (message: string) => new ApiException(HttpStatus.GONE, 'GONE', message),
  conflict: (message: string) => new ApiException(HttpStatus.CONFLICT, 'CONFLICT', message),
  payloadTooLarge: (message: string) =>
    new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, 'PAYLOAD_TOO_LARGE', message),
  unsupported: (message: string) =>
    new ApiException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'UNSUPPORTED_MEDIA_TYPE', message),
  rateLimited: (retryAfterMs?: number) =>
    new ApiException(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.', {
      retryAfterMs,
    }),
  unavailable: (message: string) =>
    new ApiException(HttpStatus.SERVICE_UNAVAILABLE, 'SERVICE_UNAVAILABLE', message),
};
