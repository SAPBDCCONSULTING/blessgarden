import { AccountStatus, Language } from '@prisma/client';

/**
 * Request-scoped identity context, loaded once per request by the session
 * guard. Permission checks are always performed against `permissionKeys`,
 * which come from the database role mapping (BRD 3.4).
 */
export interface UserContext {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  language: Language;
  uiLargeText: boolean;
  status: AccountStatus;
  isAdminSession: boolean;
  roles: string[];
  roleNames: string[];
  isSuperAdmin: boolean;
  isCommitteeAdmin: boolean;
  isModerator: boolean;
  permissionKeys: Set<string>;
  householdId: string | null;
  houseLabel: string | null;
  isPrimaryContact: boolean;
  restrictions: { kind: string; reason: string | null; expiresAt: Date | null }[];
  committeeDesignation: string | null;
  sessionVerifiedAt: Date | null;
}

export function hasPermission(user: UserContext, key: string): boolean {
  return user.permissionKeys.has(key);
}

export function isAdminLike(user: UserContext): boolean {
  return user.isCommitteeAdmin || user.isSuperAdmin;
}

export function isPostingRestricted(user: UserContext): boolean {
  const now = Date.now();
  return user.restrictions.some(
    (r) =>
      r.kind === 'POSTING_RESTRICTED' &&
      (!r.expiresAt || r.expiresAt.getTime() > now),
  );
}

/** Cookie carrying the opaque session token. */
export const SESSION_COOKIE = 'bc_session';

/** Session TTLs (BRD 4.2). */
export const RESIDENT_SESSION_TTL_MS = 30 * 24 * 3_600_000; // 30 days, sliding
export const ADMIN_SESSION_TTL_MS = 8 * 3_600_000; // 8 hours of inactivity
