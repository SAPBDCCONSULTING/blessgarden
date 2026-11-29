import { Injectable } from '@nestjs/common';
import { Prisma, HouseholdRelationship } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { audit } from '../../common/audit-helpers';
import { logger } from '../../common/logger';
import { RateLimitService } from '../../common/security/rate-limit.service';
import { verifyPhoneToken } from '../../common/security/cookies';
import { listMatchesPhone, normalizePhone, PhoneError } from '../../common/utils/phone';
import { UserContext } from '../../common/user-context';
import { SettingsService } from '../settings/settings.service';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * Resident registration and approval (BRD 4.3, 4.4): OTP verified before
 * submission, privacy notice + guidelines + AI-processing notice accepted,
 * accounts created as Pending Approval and never granted access until an
 * admin approves. Invite codes pre-fill house numbers; the imported
 * resident list speeds admin verification.
 */
@Injectable()
export class RegistrationsService {
  constructor(
    private prisma: PrismaService,
    private settings: SettingsService,
    private notifications: NotificationsService,
    private limiter: RateLimitService,
  ) {}

  async submit(input: {
    registrationToken: string;
    fullName: string;
    email?: string;
    houseNumber: string;
    floor?: string;
    relationship: HouseholdRelationship;
    notes?: string;
    inviteCode?: string;
    consents: { privacy: boolean; guidelines: boolean; aiNotice: boolean; adult: boolean };
    ip: string;
  }) {
    // The OTP proof is required before submission (BRD 4.3).
    const phone = verifyPhoneToken(input.registrationToken);
    if (!phone) throw ApiError.badRequest('Verify your mobile number again before submitting.');

    if (this.limiter.check(`register:${input.ip}`, 5, 3_600_000).allowed === false) {
      throw ApiError.rateLimited();
    }
    const settings = await this.settings.getSettings();
    if (!settings.registrationEnabled) {
      throw ApiError.forbidden('Registration is closed right now. Please contact the committee.');
    }
    const { consents } = input;
    if (!consents.privacy || !consents.guidelines || !consents.aiNotice || !consents.adult) {
      throw ApiError.badRequest('Please accept the privacy notice, community guidelines, the AI processing note and confirm you are 18 or older.');
    }

    let inviteCodeId: string | undefined;
    if (input.inviteCode) {
      const code = await this.prisma.inviteCode.findUnique({ where: { code: input.inviteCode.toUpperCase() } });
      if (!code || !code.active || code.uses >= code.maxUses || (code.expiresAt && code.expiresAt < new Date())) {
        throw ApiError.badRequest('This invite code is not valid.');
      }
      if (code.houseNumber && code.houseNumber !== input.houseNumber) {
        throw ApiError.badRequest('This invite code belongs to a different house.');
      }
      inviteCodeId = code.id;
    } else if (settings.requireInvite) {
      throw ApiError.badRequest('An invite code from the committee is required to register.');
    }

    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing) {
      throw ApiError.conflict('This mobile number already has an account. Sign in instead, or contact the committee.');
    }

    // Resident-list matching to speed up admin verification (BRD 4.3).
    const candidates = await this.prisma.residentListEntry.findMany({ where: { matched: false } });
    const match = candidates.find((c) => (c.phone ? listMatchesPhone(c.phone, phone) : false)) ?? null;
    const houseMatch = candidates.find(
      (c) => c.houseNumber?.trim().toLowerCase() === input.houseNumber.trim().toLowerCase(),
    );
    const matchedEntry = match ?? houseMatch;

    const user = await this.prisma.user.create({
      data: {
        fullName: input.fullName.trim(),
        phone,
        email: input.email?.trim() || undefined,
        status: 'PENDING_APPROVAL',
        profile: { create: {} },
        registrations: {
          create: {
            houseNumber: input.houseNumber.trim(),
            floor: input.floor?.trim() || undefined,
            relationship: input.relationship,
            notes: input.notes,
            inviteCodeId,
            matchedResidentListEntryId: matchedEntry?.id,
          },
        },
      },
      include: { registrations: true },
    });
    await this.prisma.consentRecord.createMany({
      data: [
        { userId: user.id, kind: 'privacy', version: 'v1' },
        { userId: user.id, kind: 'guidelines', version: 'v1' },
        { userId: user.id, kind: 'ai-notice', version: 'v1' },
        { userId: user.id, kind: 'adult', version: 'v1' },
      ],
    });
    if (matchedEntry) {
      await this.prisma.residentListEntry.update({
        where: { id: matchedEntry.id },
        data: { matched: true },
      }).catch(() => undefined);
    }
    if (inviteCodeId) {
      await this.prisma.inviteCode.update({ where: { id: inviteCodeId }, data: { uses: { increment: 1 } } }).catch(() => undefined);
    }

    // Admins receive a notification (BRD 4.4).
    await this.notifications.notifyRoleHolders(['committee_admin', 'super_admin'], {
      typeKey: 'registration.pending',
      title: 'New registration to review',
      body: `${user.fullName} has applied to join the community.`,
      link: '/admin/registrations',
      entityType: 'RegistrationRequest',
      entityId: user.registrations?.id,
      dedupeKey: `reg:${user.id}`,
    });

    logger.info('registration.submitted', { userId: user.id, house: input.houseNumber });
    return { status: 'PENDING_APPROVAL' as const, message: 'Your registration is awaiting committee approval.' };
  }

  list(filters: { status?: string; q?: string }) {
    const where: Prisma.RegistrationRequestWhereInput = {};
    if (filters.status) where.status = filters.status as Prisma.EnumAccountStatusFilter['equals'];
    if (filters.q) {
      where.OR = [
        { user: { fullName: { contains: filters.q, mode: 'insensitive' } } },
        { user: { phone: { contains: filters.q } } },
        { houseNumber: { contains: filters.q, mode: 'insensitive' } },
      ];
    }
    return this.prisma.registrationRequest.findMany({
      where,
      include: {
        user: { select: { id: true, fullName: true, phone: true, email: true, createdAt: true, status: true, profile: true } },
        approvals: { orderBy: { at: 'desc' } },
      },
      orderBy: { createdAt: 'asc' },
      take: 300,
    });
  }

  async get(id: string) {
    const request = await this.prisma.registrationRequest.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, phone: true, email: true, status: true, profile: true } },
        approvals: { orderBy: { at: 'desc' } },
      },
    });
    if (!request) throw ApiError.notFound('Registration request');
    return request;
  }

  /** Admin approval: creates/fills the household link and activates access. */
  async approve(
    admin: UserContext, id: string,
    data: { householdId?: string; newHouse?: { houseNumber: string; floor?: string }; isPrimaryContact?: boolean },
  ) {
    const request = await this.prisma.registrationRequest.findUnique({ where: { id } });
    if (!request) throw ApiError.notFound('Registration request');
    if (request.status !== 'PENDING_APPROVAL' && request.status !== 'INFORMATION_REQUESTED') {
      throw ApiError.conflict('This registration was already handled. Use the resident profile to change account status.');
    }

    let householdId = data.householdId;
    if (!householdId && data.newHouse) {
      const dup = await this.prisma.household.findFirst({
        where: { houseNumber: data.newHouse.houseNumber, floor: data.newHouse.floor ?? null },
      });
      householdId = dup
        ? dup.id
        : (await this.prisma.household.create({
            data: { houseNumber: data.newHouse.houseNumber.trim(), floor: data.newHouse.floor?.trim() || undefined },
          })).id;
    }
    if (!householdId) {
      const dup = await this.prisma.household.findFirst({
        where: { houseNumber: request.houseNumber, floor: request.floor ?? null },
      });
      householdId = dup
        ? dup.id
        : (await this.prisma.household.create({
            data: { houseNumber: request.houseNumber, floor: request.floor ?? undefined },
          })).id;
    }

    const [user] = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id: request.userId }, data: { status: 'ACTIVE' } });
      await tx.registrationRequest.update({
        where: { id }, data: { status: 'ACTIVE', decidedById: admin.id, decidedAt: new Date() },
      });
      if (data.isPrimaryContact) {
        await tx.householdMember.updateMany({ where: { householdId, leftAt: null }, data: { isPrimaryContact: false } });
      }
      await tx.householdMember.upsert({
        where: { householdId_userId: { householdId, userId: request.userId } },
        create: { householdId, userId: request.userId, relationship: request.relationship, isPrimaryContact: data.isPrimaryContact ?? true },
        update: { relationship: request.relationship, leftAt: null },
      });
      await tx.householdMembershipHistory.create({
        data: { householdId, userId: request.userId, userLabel: user.fullName, action: 'JOINED', detail: 'approved via registration', changedById: admin.id },
      });
      await tx.household.update({ where: { id: householdId }, data: { isVacant: false } });
      await tx.approvalHistory.create({ data: { requestId: id, action: 'APPROVED', byId: admin.id } });
      return [user];
    });
    await audit(this.prisma, {
      action: 'registration.approve', byId: admin.id, byName: admin.fullName,
      targetType: 'RegistrationRequest', targetId: id, after: { userId: user.id, householdId },
    });
    await this.notifications.create({
      userId: request.userId,
      typeKey: 'registration.decision',
      title: 'Your registration was approved',
      body: 'Welcome to the community! Sign in with your mobile number to get started.',
      link: '/',
      dedupeKey: `reg-decision:${id}`,
    });
    return { ok: true };
  }

  async reject(admin: UserContext, id: string, reason?: string) {
    const request = await this.prisma.registrationRequest.findUnique({ where: { id } });
    if (!request) throw ApiError.notFound('Registration request');
    if (request.status !== 'PENDING_APPROVAL' && request.status !== 'INFORMATION_REQUESTED') {
      throw ApiError.conflict('This registration was already handled.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: request.userId }, data: { status: 'REJECTED' } });
      await tx.registrationRequest.update({
        where: { id }, data: { status: 'REJECTED', decidedById: admin.id, decidedAt: new Date(), decisionNote: reason },
      });
      await tx.approvalHistory.create({ data: { requestId: id, action: 'REJECTED', byId: admin.id, note: reason } });
    });
    await audit(this.prisma, {
      action: 'registration.reject', byId: admin.id, byName: admin.fullName,
      targetType: 'RegistrationRequest', targetId: id, reason,
    });
    await this.notifications.create({
      userId: request.userId, typeKey: 'registration.decision',
      title: 'Your registration was not approved',
      body: reason ? `Reason: ${reason}` : 'Please contact the committee for details.',
      dedupeKey: `reg-decision:${id}`,
    });
    return { ok: true };
  }

  async requestInfo(admin: UserContext, id: string, note: string) {
    const request = await this.prisma.registrationRequest.findUnique({ where: { id } });
    if (!request) throw ApiError.notFound('Registration request');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: request.userId }, data: { status: 'INFORMATION_REQUESTED' } });
      await tx.registrationRequest.update({
        where: { id }, data: { status: 'INFORMATION_REQUESTED', decidedById: admin.id, decidedAt: new Date(), decisionNote: note },
      });
      await tx.approvalHistory.create({ data: { requestId: id, action: 'INFO_REQUESTED', byId: admin.id, note } });
    });
    await audit(this.prisma, {
      action: 'registration.info-request', byId: admin.id, byName: admin.fullName,
      targetType: 'RegistrationRequest', targetId: id, reason: note,
    });
    await this.notifications.create({
      userId: request.userId, typeKey: 'registration.decision',
      title: 'The committee needs a little more information',
      body: note, dedupeKey: `reg-info:${id}`,
    });
    return { ok: true };
  }

  /** Applicants answer an information request and resubmit (BRD 4.4). */
  async addInfo(userId: string, requestId: string, notes: string) {
    const request = await this.prisma.registrationRequest.findUnique({ where: { id: requestId } });
    if (!request || request.userId !== userId) throw ApiError.notFound('Registration request');
    if (request.status !== 'INFORMATION_REQUESTED') throw ApiError.conflict('This request is not waiting for information.');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: 'PENDING_APPROVAL' } });
      await tx.registrationRequest.update({ where: { id: requestId }, data: { status: 'PENDING_APPROVAL', notes } });
      await tx.approvalHistory.create({ data: { requestId, action: 'RESUBMITTED', byId: userId, note: notes } });
    });
    await this.notifications.notifyRoleHolders(['committee_admin', 'super_admin'], {
      typeKey: 'registration.pending', title: 'Registration updated',
      body: "An applicant answered the committee's information request.",
      link: '/admin/registrations', entityType: 'RegistrationRequest', entityId: requestId,
      dedupeKey: `reg-resubmitted:${requestId}`,
    });
    return { ok: true };
  }

  /** Resident-list import for verification matching (BRD 4.3). */
  async importList(admin: UserContext, entries: { name?: string; phone?: string; houseNumber: string; floor?: string }[]) {
    if (entries.length > 2000) throw ApiError.payloadTooLarge('Import at most 2000 rows at a time.');
    const created = await this.prisma.residentListEntry.createMany({
      data: entries.map((e) => ({
        name: e.name, phone: e.phone ? safePhone(e.phone) : undefined, houseNumber: e.houseNumber, floor: e.floor,
      })),
    });
    await audit(this.prisma, {
      action: 'registration.import-list', byId: admin.id, byName: admin.fullName,
      targetType: 'ResidentList', after: { count: created.count },
    });
    return { imported: created.count };
  }

  // ----- invite codes (BRD 4.3) -----

  async createInviteCode(admin: UserContext, data: { houseNumber?: string; floor?: string; maxUses?: number; days?: number }) {
    const { randomCode } = await import('../../common/utils/id');
    const code = await this.prisma.inviteCode.create({
      data: {
        code: randomCode(8),
        houseNumber: data.houseNumber?.trim() || undefined,
        floor: data.floor?.trim() || undefined,
        maxUses: data.maxUses ?? 1,
        createdById: admin.id,
        expiresAt: data.days ? new Date(Date.now() + data.days * 86_400_000) : undefined,
      },
    });
    await audit(this.prisma, {
      action: 'invite-code.create', byId: admin.id, byName: admin.fullName,
      targetType: 'InviteCode', targetId: code.id,
    });
    return code;
  }

  listCodes() {
    return this.prisma.inviteCode.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async deactivateCode(admin: UserContext, id: string) {
    const code = await this.prisma.inviteCode.update({ where: { id }, data: { active: false } });
    await audit(this.prisma, {
      action: 'invite-code.deactivate', byId: admin.id, byName: admin.fullName,
      targetType: 'InviteCode', targetId: id,
    });
    return code;
  }
}

function safePhone(raw: string): string | undefined {
  try {
    return normalizePhone(raw);
  } catch (err) {
    if (err instanceof PhoneError) return undefined;
    throw err;
  }
}

