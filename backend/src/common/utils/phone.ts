/**
 * Mobile number utilities (BRD section 4.1).
 * Numbers are stored in E.164 format. By default only Indian mobile numbers
 * are accepted (+91, 10 digits starting 6-9); extra country codes are
 * configurable for owners living abroad.
 */

export class PhoneError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PhoneError';
  }
}

export function formatPhone(e164: string): string {
  if (e164.startsWith('+91') && e164.length === 13) {
    const n = e164.slice(3);
    return `+91 ${n.slice(0, 5)} ${n.slice(5)}`;
  }
  return e164;
}

/** Masks a phone so logs never contain full numbers. */
export function redactPhone(phone?: string | null): string | undefined {
  if (!phone) return undefined;
  if (phone.length <= 5) return phone;
  return phone.slice(0, phone.length > 9 ? 5 : 2) + '•••••' + phone.slice(-2);
}

export function normalizePhone(raw: string, extraCountryCodes: string[] = []): string {
  const allowed = new Set(['91', ...extraCountryCodes.map((c) => c.replace(/^\+/, ''))]);
  let s = (raw || '').trim();
  if (!s) throw new PhoneError('A mobile number is required.');

  // Common Indian local formats: 09876543210, 9876543210, +91 98765 43210
  s = s.replace(/[\s\-().]/g, '');

  if (s.startsWith('00')) s = '+' + s.slice(2);

  if (s.startsWith('+')) {
    const rest = s.slice(1);
    if (!/^\d{8,15}$/.test(rest)) throw new PhoneError('This does not look like a valid mobile number.');
    let matched = false;
    for (const cc of allowed) {
      if (rest.startsWith(cc) && rest.length > cc.length) {
        matched = true;
        break;
      }
    }
    if (!matched) {
      throw new PhoneError('This country code is not accepted. Contact the committee for help.');
    }
    if (ccIsIndia(s) && !/^91[6-9]\d{9}$/.test(rest)) {
      throw new PhoneError('This does not look like a valid Indian mobile number.');
    }
    return '+' + rest;
  }

  // Indian local forms
  if (/^0[6-9]\d{9}$/.test(s)) return '+91' + s.slice(1);
  if (/^[6-9]\d{9}$/.test(s)) return '+91' + s;
  if (/^91[6-9]\d{9}$/.test(s)) return '+' + s;

  throw new PhoneError('Enter the mobile number in international format, for example +919876543210.');
}

function ccIsIndia(e164: string): boolean {
  return e164.startsWith('+91');
}

/** Is this number equal to another (both E.164)? */
export function samePhone(a?: string | null, b?: string | null): boolean {
  return !!a && !!b && a === b;
}

/** Rough check used by the resident-list matcher. */
export function listMatchesPhone(entry: string, e164: string): boolean {
  const digits = (entry || '').replace(/\D/g, '');
  const mine = (e164 || '').replace(/\D/g, '');
  if (!digits || !mine) return false;
  return mine.endsWith(digits) || digits.endsWith(mine);
}
