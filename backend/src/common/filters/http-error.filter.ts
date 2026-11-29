import { ArgumentsHost, Catch, ExceptionFilter, HttpException } from '@nestjs/common';
import { Response } from 'express';
import { logger } from '../logger';

/**
 * One consistent error envelope for the whole API (BRD section 22):
 *   { error: { code, message, details? } }
 */
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    let status = 500;
    let payload: { code: string; message: string; details?: unknown } = {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong. Please try again later.',
    };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        payload = { code: codeFor(status), message: body };
      } else if (body && typeof body === 'object') {
        const b = body as Record<string, unknown>;
        if (b.code && typeof b.code === 'string') {
          payload = {
            code: b.code,
            message: typeof b.message === 'string' ? b.message : exception.message,
            details: b.details,
          };
        } else if (Array.isArray(b.message)) {
          // class-validator pipe output
          payload = {
            code: 'VALIDATION_ERROR',
            message: 'Please check the highlighted fields and try again.',
            details: { fields: b.message },
          };
        } else {
          payload = {
            code: codeFor(status),
            message: typeof b.message === 'string' ? b.message : exception.message,
          };
        }
      }
      if (status >= 500) {
        logger.error('http', { status, code: payload.code, message: payload.message });
      }
    } else if (exception instanceof Error) {
      logger.error('http.unhandled', { err: String(exception?.message), stack: exception.stack?.slice(0, 800) });
    } else {
      logger.error('http.unhandled', { err: String(exception) });
      status = 500;
    }

    // Unknown runtime errors are masked in production-style responses.
    if (status === 500) {
      payload = { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again later.' };
    }

    res.status(status).json({ error: payload });
  }
}

function codeFor(status: number): string {
  switch (status) {
    case 400: return 'BAD_REQUEST';
    case 401: return 'UNAUTHORIZED';
    case 403: return 'FORBIDDEN';
    case 404: return 'NOT_FOUND';
    case 409: return 'CONFLICT';
    case 410: return 'GONE';
    case 413: return 'PAYLOAD_TOO_LARGE';
    case 415: return 'UNSUPPORTED_MEDIA_TYPE';
    case 422: return 'UNPROCESSABLE';
    case 429: return 'RATE_LIMITED';
    case 503: return 'SERVICE_UNAVAILABLE';
    default: return 'HTTP_' + status;
  }
}
