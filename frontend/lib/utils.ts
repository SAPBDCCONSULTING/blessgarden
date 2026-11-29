import dayjs from 'dayjs';

/** Join class names. */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

/** Format a date/time in IST, DD/MM/YYYY style. */
export function fmtDate(d?: string | Date | null): string {
  if (!d) return '';
  return dayjs(d).format('DD/MM/YYYY');
}

export function fmtDateTime(d?: string | Date | null): string {
  if (!d) return '';
  return dayjs(d).format('DD/MM/YYYY, h:mm a');
}

export function fmtTime(d?: string | Date | null): string {
  if (!d) return '';
  return dayjs(d).format('h:mm a');
}

export function rupee(n?: number | null): string {
  return n == null ? '' : `₹${n.toLocaleString('en-IN')}`;
}

/** Maps a status string to a token color + a human label. */
export function statusTone(status: string): { tone: 'open' | 'progress' | 'resolved' | 'closed' | 'pending'; label: string } {
  const s = status.replace(/_/g, ' ').toLowerCase();
  if (['submitted', 'assigned', 'in progress'].includes(s)) return { tone: 'progress', label: s };
  if (['resolved', 'active', 'scheduled', 'published', 'approved', 'fulfilled'].includes(s)) return { tone: 'resolved', label: s };
  if (['closed', 'archived', 'completed', 'expired', 'rejected', 'deactivated', 'cancelled', 'declined', 'sent'].includes(s)) return { tone: 'closed', label: s };
  if (['reopened', 'pending', 'pending approval', 'information requested', 'awaiting information'].includes(s)) return { tone: 'pending', label: s };
  return { tone: 'open', label: s };
}

export const formatPhone = (phone?: string | null): string => {
  if (!phone) return '';
  if (phone.startsWith('+91') && phone.length === 13) return `+91 ${phone.slice(3, 8)} ${phone.slice(8)}`;
  return phone;
};