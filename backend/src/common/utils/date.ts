/**
 * Date helpers. All timestamps are stored in UTC and displayed in IST
 * (BRD section 18.9). Dates use DD/MM/YYYY.
 */

const IST_OFFSET_MS = 5 * 60 * 60 * 30 * 1000 + 30 * 60 * 1000; // UTC+5:30

export const addMs = (d: Date, ms: number) => new Date(d.getTime() + ms);
export const addSeconds = (d: Date, s: number) => addMs(d, s * 1000);
export const addMinutes = (d: Date, m: number) => addMs(d, m * 60_000);
export const addHours = (d: Date, h: number) => addMs(d, h * 3_600_000);
export const addDays = (d: Date, n: number) => addMs(d, n * 86_400_000);
export const addWeeks = (d: Date, n: number) => addDays(d, n * 7);

const p2 = (n: number) => n.toString().padStart(2, '0');

/** Day/month/year of an instant as seen in IST. */
export function istParts(d: Date) {
  const shifted = new Date(d.getTime() + IST_OFFSET_MS);
  return {
    day: shifted.getUTCDate(),
    month: shifted.getUTCMonth() + 1,
    year: shifted.getUTCFullYear(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
  };
}

export function formatIstDate(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const { day, month, year } = istParts(date);
  return `${p2(day)}/${p2(month)}/${year}`;
}

export function formatIstTime(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  const { hours, minutes } = istParts(date);
  return `${p2(hours)}:${p2(minutes)}`;
}

export function formatIstDateTime(d: Date | string): string {
  return `${formatIstDate(d)}, ${formatIstTime(d)} IST`;
}

export function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** Parses "HH:MM" (IST, 24h) into minutes since midnight; null when invalid. */
export function parseHhMm(value?: string | null): number | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
  return h * 60 + mm;
}

/** Quiet-hours check (BRD 13.4): true when `nowMinutes` falls inside the window. */
export function inQuietHours(
  nowMinutes: number,
  startMinutes: number | null | undefined,
  endMinutes: number | null | undefined,
): boolean {
  if (startMinutes == null || endMinutes == null) return false;
  if (startMinutes === endMinutes) return false;
  if (startMinutes < endMinutes) {
    return nowMinutes >= startMinutes && nowMinutes < endMinutes;
  }
  // Window wraps around midnight (e.g. 22:00 → 07:00).
  return nowMinutes >= startMinutes || nowMinutes < endMinutes;
}

/**
 * Resolves relative date specs used by the seed system (BRD 24.1):
 * "now", "-3d", "+5d", "-2w", "+6h" etc.
 */
export function resolveRelativeDate(spec: string | null | undefined, base = new Date()): Date | null {
  if (!spec) return null;
  const s = spec.trim().toLowerCase();
  if (s === '' || s === 'now') return new Date(base.getTime());
  const m = /^([+-]?)\s*(\d+)\s*(m|h|d|w)$/.exec(s);
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  const n = Number(m[2]) * sign;
  const unit = m[3];
  if (unit === 'm') return addMinutes(base, n);
  if (unit === 'h') return addHours(base, n);
  if (unit === 'd') return addDays(base, n);
  return addWeeks(base, n);
}

/** Start of the current UTC day. */
export function startOfUtcDay(d = new Date()): Date {
  const x = new Date(d);
  x.setUTCHours(0, 0, 0, 0);
  return x;
}
