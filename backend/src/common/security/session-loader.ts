import { Injectable } from '@nestjs/common';
import { Session, User } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { hmacHex } from '../utils/id';
import { env } from '../../config/env';
import {
  ADMIN_SESSION_TTL_MS,
  RESIDENT_SESSION_TTL_MS,
  UserContext,
} from '../user-context';

/** Session tokens are stored only as a hash keyed with SESSION_SECRET. */
export function hashSessionToken(token: string): string {
  return hmacHex(token, env().SESSION_SECRET);
}

type FullUser = User & {
  roles: { key: string; name: string }[];
  restrictions: { kind: string; reason: string | null; expiresAt: Date | null }[];
  householdMembers: {
    isPrimaryContact: boolean;
    householdId: string;
    household: { houseNumber: string; floor: string | null };
  }[];
};

/** Loads and validates a session, returning the request user context. */
@Injectable()
export class SessionLoader {
  constructor(private prisma: PrismaService) {}

  async load(token: string | undefined): Promise<{ user: UserContext; session: Session } | null> {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
    });
    if (!session || session.revokedAt) return null;
    const now = new Date();
    if (session.expiresAt <= now) return null;

    const user = (await this.prisma.user.findUnique({
      where: { id: session.userId },
      include: {
        roles: { select: { key: true, name: true } },
        restrictions: true,
        householdMembers: {
          where: { leftAt: null },
          include: { household: { select: { houseNumber: true, floor: true } } },
        },
      },
    })) as FullUser | null;
    if (!user || user.status !== 'ACTIVE') return null;

    const roles = user.roles.map((r) => r.key);
    const isAdmin = roles.includes('super_admin') || roles.includes('committee_admin');

    // Sliding expiry (BRD 4.2). Persist at most once per minute per session.
    if (session.lastSeenAt.getTime() < now.getTime() - 60_000) {
      const ttl = isAdmin ? ADMIN_SESSION_TTL_MS : RESIDENT_SESSION_TTL_MS;
      await this.prisma.session
        .update({
          where: { id: session.id },
          data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + ttl) },
        })
        .catch(() => undefined);
    }

    const permissionRows = await this.prisma.rolePermission.findMany({
      where: { role: { key: { in: roles } } },
      include: { permission: true },
    });

    const membership = user.householdMembers.find(Boolean);

    const ctx: UserContext = {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      language: user.language,
      uiLargeText: user.uiLargeText,
      status: user.status,
      isAdminSession: session.isAdmin,
      roles,
      roleNames: user.roles.map((r) => r.name),
      isSuperAdmin: roles.includes('super_admin'),
      isCommitteeAdmin: roles.includes('committee_admin'),
      isModerator: roles.includes('moderator'),
      permissionKeys: new Set(permissionRows.map((p) => p.permission.key)),
      householdId: membership?.householdId ?? null,
      houseLabel: membership
        ? membership.household.floor
          ? `${membership.household.houseNumber} · ${membership.household.floor}`
          : membership.household.houseNumber
        : null,
      isPrimaryContact: membership?.isPrimaryContact ?? false,
      restrictions: user.restrictions.map((r) => ({
        kind: r.kind,
        reason: r.reason,
        expiresAt: r.expiresAt,
      })),
      committeeDesignation: user.committeeDesignation,
      sessionVerifiedAt: session.verifiedAt ?? session.createdAt,
    };
    return { user: ctx, session };
  }

  /** Ends every session of a user immediately (used on deactivation). */
  async revokeAllForUser(userId: string) {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

