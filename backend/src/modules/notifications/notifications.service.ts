import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { RateLimitService } from '../../common/security/rate-limit.service';
import { JobsService, Jobs } from '../jobs/jobs.service';
import { istParts, inQuietHours, parseHhMm } from '../../common/utils/date';
import { logger } from '../../common/logger';
import { env } from '../../config/env';
import { SmsSender } from '../../integrations/sms/otp-providers';
import { EMAIL_PROVIDER, EmailProvider } from '../../integrations/email/email-providers';
import { PushService } from '../../integrations/push/push.service';

export interface CreateNotificationInput {
  userId: string;
  typeKey: string;
  title: string;
  body?: string;
  link?: string;
  entityType?: string;
  entityId?: string;
  dedupeKey?: string;
  /** Critical alerts override quiet hours and preferences (BRD 13.4). */
  bypassQuietHours?: boolean;
}

/**
 * Notification core (BRD 13): in-app rows always land; Web Push, SMS and
 * email honour per-type preferences and quiet hours. Duplicates for the
 * same event are suppressed via the dedupe key.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private prisma: PrismaService,
    private limiter: RateLimitService,
    private jobs: JobsService,
    private push: PushService,
    private sms: SmsSender,
    @Inject(EMAIL_PROVIDER) private email: EmailProvider,
  ) {}

  async create(input: CreateNotificationInput) {
    const type = await this.prisma.notificationTypeRef.findUnique({
      where: { key: input.typeKey },
    });
    const isCritical = type?.isCritical ?? false;
    const bypass = isCritical || !!input.bypassQuietHours;

    // 1) In-app row, deduplicated per user+event.
    try {
      await this.prisma.notification.create({
        data: {
          userId: input.userId,
          typeKey: input.typeKey,
          title: input.title,
          body: input.body,
          link: input.link,
          entityType: input.entityType,
          entityId: input.entityId,
          dedupeKey: input.dedupeKey ?? null,
        },
      });
    } catch (err) {
      if ((err as Prisma.PrismaClientKnownRequestError)?.code === 'P2002') {
        return { ok: true, deduped: true };
      }
      throw err;
    }

    // 2) Quiet hours (BRD 13.4) — critical alerts always break through.
    if (!bypass) {
      const userQuiet = await this.prisma.user.findUnique({
        where: { id: input.userId },
        select: { quietHoursStart: true, quietHoursEnd: true },
      });
      const nowMinutes = nowIstMinutes();
      const start = parseHhMm(userQuiet?.quietHoursStart ?? null);
      const end = parseHhMm(userQuiet?.quietHoursEnd ?? null);
      if (inQuietHours(nowMinutes, start, end)) return { ok: true, quietHours: true };
    }

    const [pref, user] = await Promise.all([
      this.prisma.notificationPreference.findUnique({
        where: { userId_typeKey: { userId: input.userId, typeKey: input.typeKey } },
      }),
      this.prisma.user.findUnique({
        where: { id: input.userId },
        select: { phone: true, email: true },
      }),
    ]);

    const wantPush = bypass || (pref ? pref.push : type?.defaultPush ?? true);
    const wantSms = bypass && isCritical && (type?.defaultSms ?? false);
    const wantEmail = bypass || (pref ? pref.email : type?.defaultEmail ?? false);

    if (wantPush) {
      const subs = await this.prisma.pushSubscription.findMany({
        where: { userId: input.userId, disabledAt: null },
      });
      if (subs.length > 0) {
        await this.jobs.send(Jobs.NOTIFY_PUSH, {
          userId: input.userId,
          title: input.title,
          body: input.body,
          link: input.link,
          typeKey: input.typeKey,
          endpointIds: subs.map((s) => s.id),
        });
      }
    }
    if (wantSms && user && this.limiter.check('sms:daily', env().SMS_DAILY_CAP, 86_400_000).allowed) {
      await this.sms
        .send(user.phone, `${input.title}${input.body ? ` — ${input.body}` : ''}`)
        .catch((err) => logger.warn('notify.sms', { err: String(err?.message ?? err) }));
    }
    if (wantEmail && user?.email) {
      await this.email.send(user.email, input.title, input.body ?? input.title).catch(() => undefined);
    }
    return { ok: true };
  }

  /** Fan-out to many recipients (e.g. a published announcement). */
  async createMany(userIds: string[], input: Omit<CreateNotificationInput, 'userId'>) {
    for (const userId of userIds) {
      await this.create({ ...input, userId }).catch((err) =>
        logger.warn('notify.fanout', { userId, err: String(err?.message ?? err) }),
      );
    }
  }

  async notifyRoleHolders(roleKeys: string[], input: Omit<CreateNotificationInput, 'userId'>) {
    const holders = await this.prisma.user.findMany({
      where: { status: 'ACTIVE', roles: { some: { key: { in: roleKeys } } } },
      select: { id: true },
    });
    await this.createMany(holders.map((h) => h.id), input);
    return holders.length;
  }

  // ---------- notification centre ----------

  list(userId: string, opts: { after?: string; take?: number; unreadOnly?: boolean }) {
    const take = Math.min(Math.max(opts.take ?? 30, 1), 100);
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(opts.unreadOnly ? { readAt: null } : {}),
    };
    if (opts.after) {
      const cursor = decodeSimple(opts.after);
      if (cursor.t && cursor.id) {
        where.OR = [
          { createdAt: { lt: cursor.t } },
          { createdAt: cursor.t, id: { lt: cursor.id } },
        ] as Prisma.NotificationWhereInput['OR'];
      }
    }
    const itemsPromise = this.prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
    });
    const unreadPromise = this.prisma.notification.count({ where: { userId, readAt: null } });
    return Promise.all([itemsPromise, unreadPromise]).then(([items, unread]) => {
      const last = items[items.length - 1];
      return {
        wrapped: true as const,
        data: {
          items,
          unread,
          nextCursor: items.length === take && last ? encodeSimple(last.createdAt, last.id) : undefined,
        },
      };
    });
  }

  async markRead(userId: string, ids: string[]) {
    await this.prisma.notification.updateMany({
      where: { userId, id: { in: ids } },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }

  async unreadCount(userId: string) {
    return { unread: await this.prisma.notification.count({ where: { userId, readAt: null } }) };
  }

  // ---------- preferences ----------

  async listPreferences(userId: string) {
    const [types, rows] = await Promise.all([
      this.prisma.notificationTypeRef.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.notificationPreference.findMany({ where: { userId } }),
    ]);
    const byType = new Map(rows.map((r) => [r.typeKey, r]));
    return types.map((t) => ({
      typeKey: t.key,
      nameEn: t.nameEn,
      nameHi: t.nameHi,
      isCritical: t.isCritical,
      push: byType.get(t.key)?.push ?? t.defaultPush,
      sms: byType.get(t.key)?.sms ?? t.defaultSms,
      email: byType.get(t.key)?.email ?? t.defaultEmail,
    }));
  }

  async updatePreference(
    userId: string,
    typeKey: string,
    patch: { push?: boolean; sms?: boolean; email?: boolean },
  ) {
    const type = await this.prisma.notificationTypeRef.findUnique({ where: { key: typeKey } });
    if (!type) return { ok: false };
    // Critical alerts cannot be silenced (BRD 13.4).
    if (type.isCritical) return { ok: true, locked: true };
    await this.prisma.notificationPreference.upsert({
      where: { userId_typeKey: { userId, typeKey } },
      create: {
        userId,
        typeKey,
        push: patch.push ?? type.defaultPush,
        sms: patch.sms ?? type.defaultSms,
        email: patch.email ?? type.defaultEmail,
      },
      update: patch,
    });
    return { ok: true };
  }

  // ---------- web push subscriptions (BRD 13.3) ----------

  async subscribePush(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }) {
    if (!this.push.enabled) {
      return { ok: false, reason: 'Web Push is not configured on this server.' };
    }
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: { userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      update: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, disabledAt: null, lastErrorAt: null },
    });
    return { ok: true };
  }

  async unsubscribePush(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.updateMany({
      where: { userId, endpoint },
      data: { disabledAt: new Date() },
    });
    return { ok: true };
  }

  vapidPublicKey() {
    return { publicKey: this.push.vapidPublicKey, enabled: this.push.enabled };
  }
}

function nowIstMinutes(): number {
  const { hours, minutes } = istParts(new Date());
  return hours * 60 + minutes;
}

function encodeSimple(createdAt: Date, id: string): string {
  return Buffer.from(JSON.stringify({ t: createdAt.toISOString(), id })).toString('base64url');
}

function decodeSimple(cursor: string): { t?: Date; id?: string } {
  try {
    const raw = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    return { t: raw.t ? new Date(raw.t) : undefined, id: raw.id ?? undefined };
  } catch {
    return {};
  }
}

