import { PrismaService } from '../database/prisma.module';
import { ApiException } from './http-errors';
import { UserContext } from './user-context';

/**
 * Audit logging helper (BRD section 16): every important administrative
 * action is recorded with the responsible user, target and JSON snapshots.
 * Records are append-only — no update or delete paths exist anywhere.
 */
export interface AuditEntry {
  action: string;
  byId?: string;
  byName?: string;
  targetType?: string;
  targetId?: string;
  before?: unknown;
  after?: unknown;
  reason?: string;
}

export async function audit(prisma: PrismaService, entry: AuditEntry): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action: entry.action,
      byId: entry.byId ?? undefined,
      byName: entry.byName ?? undefined,
      targetType: entry.targetType ?? undefined,
      targetId: entry.targetId ?? undefined,
      before: entry.before === undefined ? undefined : JSON.stringify(entry.before),
      after: entry.after === undefined ? undefined : JSON.stringify(entry.after),
      reason: entry.reason ?? undefined,
    },
  });
}

/**
 * Sensitive administrative actions (role changes, deactivation, settings)
 * require a fresh OTP verification (BRD 4.1). Verified at login or via
 * /auth/re-verify.
 */
export function assertRecentVerification(user: UserContext, windowMs = 30 * 60 * 1000): void {
  const at = user.sessionVerifiedAt?.getTime() ?? 0;
  if (!at || Date.now() - at > windowMs) {
    throw new ApiException(403, 'REAUTH_REQUIRED', 'Please verify your mobile number again to continue.');
  }
}
