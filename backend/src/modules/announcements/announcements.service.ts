import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { audienceMatches } from '../ai/assistant.service';
import { audit } from '../../common/audit-helpers';
import { NotificationsService } from '../notifications/notifications.service';

export interface AnnouncementInput {
  title: string;
  body: string;
  categoryKey?: string;
  isCritical?: boolean;
  publishNow?: boolean;
  scheduledFor?: string;
  expiresAt?: string;
  pinned?: boolean;
  requiresAcknowledgement?: boolean;
  acknowledgementDeadline?: string;
  audience?: { type: 'ALL' | 'HOUSEHOLDS' | 'ROLES'; householdIds?: string[]; roleKeys?: string[] };
}

/** Announcements and official notices (BRD 7). */
@Injectable()
export class AnnouncementsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  /** Resident view: published, targeted to me, not expired (critical first). */
  async listFor(user: UserContext, opts: { after?: string; take?: number; categoryKey?: string }) {
    const published = await this.prisma.announcement.findMany({
      where: { status: 'PUBLISHED', OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      orderBy: [{ isCritical: 'desc' }, { pinnedAt: 'desc' }, { publishedAt: 'desc' }],
      include: { audiences: true, category: true },
      take: 300,
    });
    const mine = published.filter((a) => audienceMatches(user, a.audiences));
    const read = await this.prisma.announcementRead.findMany({
      where: { userId: user.id, announcementId: { in: mine.map((a) => a.id) } },
      select: { announcementId: true },
    });
    const readSet = new Set(read.map((r) => r.announcementId));
    const critical = mine.filter((a) => a.isCritical);
    return {
      critical,
      items: mine.map(({ audiences, ...a }) => ({ ...a, unread: !readSet.has(a.id) })),
    };
  }

  async getFor(user: UserContext, id: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id },
      include: { audiences: true, category: true },
    });
    if (!announcement || announcement.status !== 'PUBLISHED') throw ApiError.notFound('Announcement');
    if (!audienceMatches(user, announcement.audiences)) throw ApiError.notFound('Announcement');

    const [read, ack] = await Promise.all([
      this.prisma.announcementRead.findUnique({
        where: { announcementId_userId: { announcementId: id, userId: user.id } },
      }),
      this.prisma.announcementAcknowledgement.findUnique({
        where: { announcementId_userId: { announcementId: id, userId: user.id } },
      }),
    ]);
    return { ...announcement, read: !!read, acknowledged: !!ack };
  }

  async markRead(user: UserContext, id: string) {
    await this.prisma.announcementRead.upsert({
      where: { announcementId_userId: { announcementId: id, userId: user.id } },
      create: { announcementId: id, userId: user.id },
      update: {},
    });
    return { ok: true };
  }

  async acknowledge(user: UserContext, id: string) {
    const announcement = await this.prisma.announcement.findUnique({ where: { id } });
    if (!announcement || !announcement.requiresAcknowledgement) {
      throw ApiError.badRequest('This notice does not require acknowledgement.');
    }
    await this.prisma.announcementAcknowledgement.upsert({
      where: { announcementId_userId: { announcementId: id, userId: user.id } },
      create: { announcementId: id, userId: user.id, householdId: user.householdId },
      update: { householdId: user.householdId },
    });
    return { ok: true };
  }

  // ----- admin functions (BRD 7.4) -----

  async adminList(status?: string) {
    return this.prisma.announcement.findMany({
      where: status ? { status: status as never } : {},
      orderBy: { updatedAt: 'desc' },
      include: { category: true, audiences: { include: { household: { select: { houseNumber: true } } } }, _count: { select: { reads: true, acknowledgements: true } } },
      take: 300,
    });
  }

  async adminGet(id: string) {
    const a = await this.prisma.announcement.findUnique({
      where: { id },
      include: { category: true, audiences: { include: { household: { select: { houseNumber: true, floor: true } } } }, versions: { orderBy: { version: 'desc' } } },
    });
    if (!a) throw ApiError.notFound('Announcement');
    return a;
  }

  async create(admin: UserContext, input: AnnouncementInput) {
    const category = input.categoryKey ? await this.prisma.announcementCategory.findUnique({ where: { key: input.categoryKey } }) : null;
    const announcement = await this.prisma.announcement.create({
      data: {
        authorId: admin.id,
        title: input.title.trim(),
        body: input.body.trim(),
        categoryId: category?.id ?? null,
        status: input.publishNow || !input.scheduledFor ? 'DRAFT' : 'SCHEDULED',
        isCritical: input.isCritical ?? false,
        pinnedAt: input.pinned ? new Date() : null,
        scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        requiresAcknowledgement: input.requiresAcknowledgement ?? false,
        acknowledgementDeadline: input.acknowledgementDeadline ? new Date(input.acknowledgementDeadline) : null,
        audiences: { create: audienceRows(input.audience) },
        versions: { create: { version: 1, title: input.title.trim(), body: input.body.trim(), editedById: admin.id } },
      },
    });
    await audit(this.prisma, {
      action: 'announcement.create', byId: admin.id, byName: admin.fullName,
      targetType: 'Announcement', targetId: announcement.id,
      after: { title: announcement.title, status: announcement.status },
    });
    if (input.publishNow) await this.publish(admin, announcement.id);
    return announcement;
  }

  async update(admin: UserContext, id: string, input: AnnouncementInput) {
    const existing = await this.prisma.announcement.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Announcement');
    const category = input.categoryKey ? await this.prisma.announcementCategory.findUnique({ where: { key: input.categoryKey } }) : null;
    await this.prisma.announcementAudience.deleteMany({ where: { announcementId: id } });
    const announcement = await this.prisma.announcement.update({
      where: { id },
      data: {
        title: input.title.trim(),
        body: input.body.trim(),
        categoryId: category?.id ?? null,
        isCritical: input.isCritical ?? existing.isCritical,
        pinnedAt: input.pinned ? new Date() : existing.pinnedAt,
        scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : null,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        requiresAcknowledgement: input.requiresAcknowledgement ?? existing.requiresAcknowledgement,
        acknowledgementDeadline: input.acknowledgementDeadline ? new Date(input.acknowledgementDeadline) : null,
        audiences: { create: audienceRows(input.audience) },
      },
    });
    if (existing.status === 'PUBLISHED' || existing.status === 'ARCHIVED') {
      const latest = await this.prisma.announcementVersion.findFirst({ where: { announcementId: id }, orderBy: { version: 'desc' } });
      await this.prisma.announcementVersion.create({
        data: { announcementId: id, version: (latest?.version ?? 1) + 1, title: input.title.trim(), body: input.body.trim(), editedById: admin.id },
      });
    }
    await audit(this.prisma, {
      action: 'announcement.update', byId: admin.id, byName: admin.fullName,
      targetType: 'Announcement', targetId: id,
    });
    return announcement;
  }

  async publish(admin: UserContext, id: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id }, include: { audiences: true },
    });
    if (!announcement) throw ApiError.notFound('Announcement');
    const updated = await this.prisma.announcement.update({
      where: { id }, data: { status: 'PUBLISHED', publishedAt: new Date(), scheduledFor: null },
    });
    await audit(this.prisma, {
      action: 'announcement.publish', byId: admin.id, byName: admin.fullName,
      targetType: 'Announcement', targetId: id,
    });
    await this.fanOut(announcement);
    return updated;
  }

  private async fanOut(announcement: { id: string; title: string; body: string; isCritical: boolean; audiences: { audienceType: string; householdId: string | null; roleKey: string | null }[] }) {
    const recipients = await this.prisma.user.findMany({
      where: { status: 'ACTIVE' },
      include: {
        householdMembers: { where: { leftAt: null }, select: { householdId: true } },
        roles: { select: { key: true } },
      },
    });
    const audience = announcement.audiences;
    const userIds = recipients
      .filter((u) => {
        if (audience.length === 0 || audience.some((a) => a.audienceType === 'ALL')) return true;
        const householdId = u.householdMembers[0]?.householdId ?? null;
        const roles = u.roles.map((r) => r.key);
        return audience.some(
          (a) =>
            (a.audienceType === 'HOUSEHOLDS' && a.householdId && a.householdId === householdId) ||
            (a.audienceType === 'ROLES' && a.roleKey && roles.includes(a.roleKey)),
        );
      })
      .map((u) => u.id);

    await this.notifications.createMany(userIds, {
      typeKey: announcement.isCritical ? 'announcement.critical' : 'announcement.new',
      title: announcement.isCritical ? `⚠️ ${announcement.title}` : announcement.title,
      body: announcement.body.slice(0, 200),
      link: `/announcements/${announcement.id}`,
      entityType: 'Announcement',
      entityId: announcement.id,
      bypassQuietHours: announcement.isCritical,
      dedupeKey: `announcement:${announcement.id}`,
    });
  }

  async archive(admin: UserContext, id: string) {
    await this.prisma.announcement.update({ where: { id }, data: { status: 'ARCHIVED' } });
    await audit(this.prisma, {
      action: 'announcement.archive', byId: admin.id, byName: admin.fullName,
      targetType: 'Announcement', targetId: id,
    });
    return { ok: true };
  }

  async stats(id: string) {
    const announcement = await this.prisma.announcement.findUnique({
      where: { id }, include: { reads: true, acknowledgements: true },
    });
    if (!announcement) throw ApiError.notFound('Announcement');
    const ackHouses = new Map<string, number>();
    for (const a of announcement.acknowledgements) {
      if (a.householdId) ackHouses.set(a.householdId, (ackHouses.get(a.householdId) ?? 0) + 1);
    }
    return {
      readCount: announcement.reads.length,
      acknowledgementCount: announcement.acknowledgements.length,
      totalResidents: await this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      requiresAcknowledgement: announcement.requiresAcknowledgement,
      houses: [...ackHouses.entries()].map(([householdId, acked]) => ({ householdId, acked })),
    };
  }

  // ----- background jobs (BRD 19.4) -----

  async publishDue(): Promise<number> {
    const due = await this.prisma.announcement.findMany({
      where: { status: 'SCHEDULED', scheduledFor: { lte: new Date() } },
      include: { audiences: true },
    });
    for (const a of due) {
      await this.prisma.announcement.update({
        where: { id: a.id }, data: { status: 'PUBLISHED', publishedAt: new Date(), scheduledFor: null },
      });
      await this.fanOut(a);
    }
    return due.length;
  }

  async expireDue(): Promise<number> {
    const expired = await this.prisma.announcement.findMany({
      where: { status: 'PUBLISHED', expiresAt: { lte: new Date() } },
    });
    for (const a of expired) {
      await this.prisma.announcement.update({ where: { id: a.id }, data: { status: 'ARCHIVED' } });
    }
    return expired.length;
  }
}

function audienceRows(audience?: AnnouncementInput['audience']): Prisma.AnnouncementAudienceCreateWithoutAnnouncementInput[] {
  if (!audience || audience.type === 'ALL') return [{ audienceType: 'ALL' }];
  if (audience.type === 'ROLES') {
    return (audience.roleKeys ?? []).map((roleKey) => ({ audienceType: 'ROLES' as const, roleKey }));
  }
  return (audience.householdIds ?? []).map((householdId) => ({
    audienceType: 'HOUSEHOLDS' as const, householdId,
  }));
}