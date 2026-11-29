import crypto from 'crypto';

/** Cryptographic helpers — IDs, tokens and one-way hashes. */

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');

export const sha256Hex = (value: string) =>
  crypto.createHash('sha256').update(value).digest('hex');

export const hmacHex = (value: string, secret: string) =>
  crypto.createHmac('sha256', secret).update(value).digest('hex');

export const newRequestId = () => crypto.randomUUID();

export const randomDigits = (n: number) => {
  let out = '';
  while (out.length < n) out += crypto.randomInt(0, 10).toString();
  return out;
};

/** Short uppercase code used for invite codes. */
export const randomCode = (n = 8) =>
  crypto
    .randomBytes(Math.ceil((n * 6) / 8))
    .toString('base64')
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase()
    .slice(0, n);
