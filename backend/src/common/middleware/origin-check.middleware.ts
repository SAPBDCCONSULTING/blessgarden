import { NextFunction, Request, Response } from 'express';
import { isAllowedOrigin } from '../allowed-origins';

/**
 * CSRF defence (BRD 23.1): secure httpOnly cookies are SameSite=Lax and
 * state-changing requests must originate from an allowed frontend origin.
 * Combined with the CORS allow-list this blocks cross-site replay attacks.
 *
 * Same-host Origins are allowed so Vercel preview/production URLs work when
 * frontend and backend share one deployment domain via service rewrites.
 */
export function makeOriginCheckMiddleware(allowedOrigins: string[]) {
  const allowed = new Set(allowedOrigins.map((o) => o.trim()).filter(Boolean));
  return (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return next();
    const origin = req.headers.origin;
    const forwarded = req.headers['x-forwarded-host'];
    const host =
      (typeof forwarded === 'string' ? forwarded.split(',')[0]?.trim() : undefined) ||
      req.headers.host;
    if (isAllowedOrigin(origin, allowed, host)) return next();
    res.status(403).json({
      error: { code: 'FORBIDDEN', message: 'Request origin is not allowed.' },
    });
  };
}
