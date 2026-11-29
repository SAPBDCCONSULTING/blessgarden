import { Injectable } from '@nestjs/common';
import { Prisma, Visibility } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { SessionLoader } from '../../common/security/session-loader';
import { ApiError } from '../../common/http-errors';
import { audit } from '../../common/audit-helpers';
import { UserContext } from '../../common/user-context';

export interface ProfilePrivacyPatch {
  phoneVisibility?: Visibility;
  emailVisibility?: Visibility;
  photoVisibility?: Visibility;
  introVisibility?: Visibility;
  houseVisibility?: Visibility;
  designationVisibility?: Visibility;
  showInDirectory?: boolean;
}

/**
 * Resident profile, privacy settings and account administration
 * (BRD sections 4.5, 11.1, 15.3, 23.4). Every profile field has its own
 * visibility: Everyone (approved residents), Admins only, or Hidden.
 */
@Injectable()
export class UsersService {
  constructor(
    private prisma: PrismaService,
    private sessions: SessionLoader,
  ) {}

  async myProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        roles: { select: { key: true, name: true } },
        householdMembers: {
          where: { leftAt: null },
          include: {
            household: {
              select: {
                houseNumber: true, floor: true, isVacant: true,
                leaseEndsAt: true, emergencyContact: true,
              },
            },
          },
        },
      },
    });
    if (!user) throw ApiError.notFound('Profile');
    const membership = user.householdMembers[0];

    return {
      id: user.id,
      fullName: user.fullName,
      phone: user.phone,
      email: user.email,
      language: user.language,
      uiLargeText: user.uiLargeText,
      status: user.status,
      committeeDesignation: user.committeeDesignation,
      roles: user.roles,
      createdAt: user.createdAt,
      privacy: {
        phoneVisibility: user.profile?.phoneVisibility ?? 'HIDDEN',
        emailVisibility: user.profile?.emailVisibility ?? 'HIDDEN',
        photoVisibility: user.profile?.photoVisibility ?? 'EVERYONE',
        introVisibility: user.profile?.introVisibility ?? 'EVERYONE',
        houseVisibility: user.profile?.houseVisibility ?? 'EVERYONE',
        designationVisibility: user.profile?.designationVisibility ?? 'EVERYONE',
        showInDirectory: user.profile?.showInDirectory ?? true,
      },
      intro: user.profile?.intro ?? null,
      designation: user.profile?.designation ?? null,
      photoFileId: user.profile?.photoFileId ?? null,
      household: membership
        ? {
            houseNumber: membership.household.houseNumber,
            floor: membership.household.floor,
            isVacant: membership.household.isVacant,
            leaseEndsAt: membership.household.leaseEndsAt,
            relationship: membership.relationship,
            isPrimaryContact: membership.isPrimaryContact,
            emergencyContact: membership.household.emergencyContact,
          }
        : null,
      restrictions: await this.prisma.userRestriction.findMany({
        where: { userId, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
        orderBy: { createdAt: 'desc' },
      }),
    };
  }

  async updateMe(
    userId: string,
    patch: {
      fullName?: string;
      email?: string;
      language?: 'EN' | 'HI';
      uiLargeText?: boolean;
      intro?: string;
      designation?: string;
      committeeDesignation?: string;
      privacy?: ProfilePrivacyPatch;
    },
  ) {
    const userData: Prisma.UserUpdateInput = {};
    if (patch.fullName) userData.fullName = patch.fullName.trim();
    if (patch.email !== undefined) userData.email = patch.email || null;
    if (patch.language) userData.language = patch.language;
    if (patch.uiLargeText !== undefined) userData.uiLargeText = patch.uiLargeText;
    if (patch.committeeDesignation !== undefined) {
      userData.committeeDesignation = patch.committeeDesignation || null;
    }

    const profileCreate: Prisma.ResidentProfileCreateInput = { user: { connect: { id: userId } } };
    const profileUpdate: Prisma.ResidentProfileUpdateInput = {};
    if (patch.intro !== undefined) {
      profileCreate.intro = patch.intro?.trim() || null;
      profileUpdate.intro = patch.intro?.trim() || null;
    }
    if (patch.designation !== undefined) {
      profileCreate.designation = patch.designation?.trim() || null;
      profileUpdate.designation = patch.designation?.trim() || null;
    }
    if (patch.privacy) {
      for (const [k, v] of Object.entries(patch.privacy)) {
        if (v === undefined) continue;
        (profileCreate as unknown as Record<string, unknown>)[k] = v;
        (profileUpdate as unknown as Record<string, unknown>)[k] = v;
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (Object.keys(userData).length > 0) {
        await tx.user.update({ where: { id: userId }, data: userData });
      }
      const touchingProfile =
        patch.intro !== undefined || patch.designation !== undefined || !!patch.privacy;
      if (touchingProfile) {
        await tx.residentProfile.upsert({
          where: { userId },
          create: profileCreate,
          update: profileUpdate,
        });
      }
    });
    return { ok: true };
  }

  async setPhoto(userId: string, photoFileId: string | null) {
    await this.prisma.residentProfile.upsert({
      where: { userId },
      create: { userId, photoFileId },
      update: { photoFileId },
    });
    return { ok: true, photoFileId };
  }

  // ---------- account administration (BRD 15.3) ----------

  async adminList(filters: { q?: string; status?: string; householdId?: string; restricted?: boolean }) {
    const where: Prisma.UserWhereInput = {};
    if (filters.status) where.status = filters.status as Prisma.EnumAccountStatusFilter['equals'];
    if (filters.householdId) {
      where.householdMembers = { some: { householdId: filters.householdId, leftAt: null } };
    }
    if (filters.q) {
      where.OR = [
        { fullName: { contains: filters.q, mode: 'insensitive' } },
        { phone: { contains: filters.q } },
        { email: { contains: filters.q, mode: 'insensitive' } },
      ];
    }
    if (filters.restricted) {
      where.restrictions = { some: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } };
    }
    const users = await this.prisma.user.findMany({
      where,
      include: {
        roles: { select: { key: true, name: true } },
        profile: { select: { showInDirectory: true, photoFileId: true } },
        householdMembers: {
          where: { leftAt: null },
          select: {
            id: true, householdId: true, relationship: true, isPrimaryContact: true,
            household: { select: { houseNumber: true, floor: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    return users.map((u) => {
      const m = u.householdMembers[0];
      return {
        id: u.id,
        seedKey: u.seedKey,
        fullName: u.fullName,
        phone: u.phone,
        email: u.email,
        status: u.status,
        language: u.language,
        roles: u.roles,
        committeeDesignation: u.committeeDesignation,
        createdAt: u.createdAt,
        lastLoginAt: u.lastLoginAt,
        household: m
          ? {
              membershipId: m.id,
              householdId: m.householdId,
              label: m.household.floor
                ? `${m.household.houseNumber} · ${m.household.floor}`
                : m.household.houseNumber,
              relationship: m.relationship,
              isPrimaryContact: m.isPrimaryContact,
            }
          : null,
        showInDirectory: u.profile?.showInDirectory ?? true,
        hasPhoto: !!u.profile?.photoFileId,
      };
    });
  }

  /** Full details including contact info — admins only (BRD 3.4). */
  async adminGet(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        roles: { select: { key: true, name: true } },
        restrictions: { orderBy: { createdAt: 'desc' }, take: 20 },
        householdMembers: { include: { household: true } },
        registrations: true,
      },
    });
    if (!user) throw ApiError.notFound('Resident');
    const consents = await this.prisma.consentRecord.findMany({
      where: { userId },
      orderBy: { acceptedAt: 'desc' },
    });
    const now = Date.now();
    return {
      user,
      consents,
      activeRestrictions: user.restrictions.filter((r) => !r.expiresAt || r.expiresAt.getTime() > now),
    };
  }

  /** Deactivation ends every session immediately (BRD 4.2). */
  async deactivate(admin: UserContext, userId: string, reason?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('Resident');
    await this.prisma.user.update({ where: { id: userId }, data: { status: 'DEACTIVATED' } });
    await this.sessions.revokeAllForUser(userId);
    await audit(this.prisma, {
      action: 'user.deactivate',
      byId: admin.id, byName: admin.fullName,
      targetType: 'User', targetId: userId,
      before: { status: user.status }, after: { status: 'DEACTIVATED' },
      reason,
    });
    return { ok: true };
  }

  async reactivate(admin: UserContext, userId: string, reason?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('Resident');
    await this.prisma.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
    await audit(this.prisma, {
      action: 'user.reactivate',
      byId: admin.id, byName: admin.fullName,
      targetType: 'User', targetId: userId,
      before: { status: user.status }, after: { status: 'ACTIVE' },
      reason,
    });
    return { ok: true };
  }

  /** Restrict a resident from posting (BRD 15.7). */
  async restrictPosting(admin: UserContext, userId: string, reason: string, expiresAt?: Date) {
    if (!reason?.trim()) throw ApiError.badRequest('A reason is required when restricting a resident.');
    await this.prisma.userRestriction.create({
      data: { userId, kind: 'POSTING_RESTRICTED', reason, restrictedById: admin.id, expiresAt },
    });
    await audit(this.prisma, {
      action: 'user.restrictPosting',
      byId: admin.id, byName: admin.fullName,
      targetType: 'User', targetId: userId,
      reason,
    });
    return { ok: true };
  }

  async unrestrictAll(admin: UserContext, userId: string) {
    await this.prisma.userRestriction.updateMany({
      where: { userId, kind: 'POSTING_RESTRICTED' },
      data: { expiresAt: new Date() },
    });
    await audit(this.prisma, {
      action: 'user.unrestrictPosting',
      byId: admin.id, byName: admin.fullName,
      targetType: 'User', targetId: userId,
    });
    return { ok: true };
  }

  /** DPDP Act (BRD 23.4): access/correction/erasure requests. */
  async requestData(userId: string, kind: 'EXPORT' | 'DELETE', note?: string) {
    const existing = await this.prisma.dataDeletionRequest.findFirst({
      where: { userId, status: 'PENDING' },
    });
    if (existing) {
      throw ApiError.conflict('You already have a pending request. The committee will contact you.');
    }
    const request = await this.prisma.dataDeletionRequest.create({ data: { userId, kind, note } });
    return { id: request.id, status: request.status };
  }

  async myDataRequests(userId: string) {
    return this.prisma.dataDeletionRequest.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }
}
