import { ComplaintStatus } from '@prisma/client';

/**
 * Complaint status lifecycle (BRD 8.6). Invalid transitions are rejected by
 * the backend; every transition records who, when and why in a
 * ComplaintUpdate.
 */
export type TransitionActor = 'ADMIN' | 'RESIDENT' | 'SYSTEM';

export const ALLOWED_TRANSITIONS: Record<ComplaintStatus, Partial<Record<ComplaintStatus, TransitionActor[]>>> = {
  SUBMITTED: {
    UNDER_REVIEW: ['ADMIN'],
    ASSIGNED: ['ADMIN'],
    CLOSED: ['ADMIN'], // invalid or duplicate — reason required
  },
  UNDER_REVIEW: {
    AWAITING_INFORMATION: ['ADMIN'],
    ASSIGNED: ['ADMIN'],
    CLOSED: ['ADMIN'],
  },
  AWAITING_INFORMATION: {
    UNDER_REVIEW: ['RESIDENT', 'ADMIN'], // resident replies
    CLOSED: ['SYSTEM', 'ADMIN'], // no reply after N days
  },
  ASSIGNED: {
    IN_PROGRESS: ['ADMIN'],
    UNDER_REVIEW: ['ADMIN'],
  },
  IN_PROGRESS: {
    RESOLVED: ['ADMIN'],
    ASSIGNED: ['ADMIN'],
  },
  RESOLVED: {
    CLOSED: ['RESIDENT', 'SYSTEM'], // resident confirms, or auto after 7 days
    REOPENED: ['RESIDENT'],
  },
  CLOSED: {
    REOPENED: ['RESIDENT', 'ADMIN'], // resident within 14 days, admin anytime
  },
  REOPENED: {
    UNDER_REVIEW: ['ADMIN'],
    ASSIGNED: ['ADMIN'],
  },
};

export const CLOSE_REQUIRES_REASON = true;

export function canTransition(
  from: ComplaintStatus,
  to: ComplaintStatus,
  actor: TransitionActor,
): boolean {
  const allowed = ALLOWED_TRANSITIONS[from];
  if (!allowed) return false;
  const actors = allowed[to];
  return !!actors && actors.includes(actor);
}

/** Returns a human message when the move is disallowed, else null. */
export function assertTransition(from: ComplaintStatus, to: ComplaintStatus, actor: TransitionActor): void {
  if (!canTransition(from, to, actor)) {
    const msg = `A complaint cannot move from ${from.replace(/_/g, ' ').toLowerCase()} to ${to.replace(/_/g, ' ').toLowerCase()}${actor !== 'ADMIN' ? ' by a resident' : ''}.`;
    const err = new Error(msg);
    (err as Error & { code?: string }).code = 'INVALID_TRANSITION';
    throw err;
  }
}

/** Final / terminal statuses used by the SLA sweep. */
export const ACTIVE_STATUSES: ComplaintStatus[] = [
  'SUBMITTED', 'UNDER_REVIEW', 'AWAITING_INFORMATION', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED',
];