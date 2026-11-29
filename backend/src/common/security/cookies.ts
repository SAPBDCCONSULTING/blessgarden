import { CookieOptions, Response } from 'express';
import { env } from '../../config/env';

/**
 * Session cookie handling (BRD 4.2): secure, httpOnly, SameSite=Lax cookie;
 * no tokens are kept in browser storage.
 */
export function sessionCookieOptions(ttlMs: number): CookieOptions {
  const cfg = env();
  return {
    httpOnly: true,
    secure: cfg.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    domain: cfg.COOKIE_DOMAIN || undefined,
    maxAge: ttlMs,
  };
}

export function setSessionCookie(res: Response, token: string, ttlMs: number) {
  res.cookie('bc_session', token, sessionCookieOptions(ttlMs));
}

export function clearSessionCookie(res: Response) {
  res.cookie('bc_session', '', {
    httpOnly: true,
    secure: env().NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    domain: env().COOKIE_DOMAIN || undefined,
    maxAge: 0,
  });
}

/** HMAC-signed short-lived token proving an OTP verified a phone number
 *  (used before account creation during registration). */
export function signPhoneToken(phone: string, ttlMs = 15 * 60_000): string {
  const payload = Buffer.from(
    JSON.stringify({ phone, exp: Date.now() + ttlMs }),
  ).toString('base64url');
  const sig = hmacHexOf(payload);
  return `${payload}.${sig}`;
}

export function verifyPhoneToken(token: string): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig || hmacHexOf(payload) !== sig) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data.phone !== 'string' || Date.now() > data.exp) return null;
    return data.phone;
  } catch {
    return null;
  }
}

import { hmacHex } from '../utils/id';
function hmacHexOf(value: string): string {
  return hmacHex(value, env().SESSION_SECRET);
}
