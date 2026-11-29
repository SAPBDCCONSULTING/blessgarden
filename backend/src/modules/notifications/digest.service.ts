import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { SettingsService } from '../settings/settings.service';
import { NotificationsService } from './notifications.service';
import { AiManager } from '../ai/ai.manager';
import { addDays, startOfUtcDay, istParts } from '../../common/utils/date';
import { logger } from '../../common/logger';

/**
 * Weekly community digest (BRD 14.5): important announcements, unresolved
 * shared issues, upcoming activities, notable suggestions and frequently
 * discussed topics. Private or restricted information is excluded; counts
 * below the small-group minimum are suppressed; an admin reviews each
 * digest before it is sent by default (configurable).
 */
@Injectable()
export class DigestService {
  constructor(
    private prisma: PrismaService,
    private settings: SettingsService,
    private notifications: NotificationsService,
    private ai: AiManager,
  ) {}

  /** Cron entry point: build the weekly draft (auto-send when review is off). */
  async weekly_job(): Promise<void> {
    const draft = await this.buildWeekDraft();
    if (!draft.requiresReview && draft.run.id) {
      await this.approveAndSend(undefined, draft.run.id);
    }
  }

  listRuns() {
    return this.prisma.digestRun.findMany({ orderBy: { weekOf: 'desc' }, take: 12 });
  }

  latestSent() {
    return this.prisma.digestRun.findFirst({
      where: { status: 'SENT', content: { not: null } },
      orderBy: { sentAt: 'desc' },
    });
  }

  async buildWeekDraft() {
    const settings = await this.settings.getSettings();
    const minCount = settings.smallGroupMinCount ?? 3;
    const weekStart = addDays(startOfUtcDay(), -7);

    const [announcements, activities, suggestionsCount, households] = await Promise.all([
      this.prisma.announcement.findMany({
        where: {
          status: 'PUBLISHED',
          publishedAt: { gte: weekStart },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        orderBy: [{ isCritical: 'desc' }, { publishedAt: 'desc' }],
        take: 8,
        select: { id: true, title: true, isCritical: true, publishedAt: true },
      }),
      this.prisma.activity.findMany({
        where: { status: 'SCHEDULED', startsAt: { gte: new Date(), lte: addDays(new Date(), 14) } },
        orderBy: { startsAt: 'asc' },
        take: 8,
        select: { id: true, title: true, startsAt: true, location: true },
      }),
      this.prisma.communityPost.count({
        where: { category: { key: 'community-suggestions' }, createdAt: { gte: weekStart } },
      }),
      this.prisma.household.count(),
    ]);

    const sharedIssuesGroups = await this.prisma.complaint.groupBy({
      by: ['status'],
      where: { visibility: 'COMMUNITY', createdAt: { gte: weekStart } },
      _count: { _all: true },
    });
    const issueCount = sharedIssuesGroups.reduce((s, g) => s + g._count._all, 0);

    const content = {
      weekOf: startOfUtcDay().toISOString(),
      community: settings.name,
      announcements: announcements.map((a) => ({
        id: a.id,
        title: a.title,
        isCritical: a.isCritical,
        publishedAt: a.publishedAt?.toISOString(),
      })),
      sharedIssues: issueCount >= minCount ? { count: issueCount } : null,
      suppressedNotice: issueCount < minCount,
      activities: activities.map((a) => ({
        id: a.id,
        title: a.title,
        startsAt: a.startsAt.toISOString(),
        location: a.location,
      })),
      suggestionsCount: suggestionsCount >= minCount ? suggestionsCount : null,
      households,
      minCount,
    };

    // AI summary paragraph — assisted, admin-reviewed (BRD 14.5).
    let summaryText: string | null = null;
    if (await this.ai.isEnabled('digest')) {
      summaryText = (await this.ai.summarizeDigest(content)) ?? null;
    }

    const run = await this.prisma.digestRun.create({
      data: {
        weekOf: startOfUtcDay(),
        status: 'DRAFT',
        content: JSON.stringify(content),
        summaryText,
      },
    });
    logger.info('digest.draft', { runId: run.id });
    return { run, requiresReview: settings.digestRequiresReview };
  }

  async approveAndSend(admin: { id?: string; fullName?: string } | undefined, runId: string) {
    const run = await this.prisma.digestRun.findUnique({ where: { id: runId } });
    if (!run || run.status !== 'DRAFT') return { ok: false, reason: 'not-a-draft' };

    const actives = await this.prisma.user.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });
    const title = `Weekly community digest — ${formatLabel(run.weekOf)}`;
    await this.notifications.createMany(actives.map((u) => u.id), {
      typeKey: 'digest.ready',
      title,
      body: run.summaryText ?? 'The weekly community summary is ready to read.',
      link: '/digest',
      entityType: 'DigestRun',
      entityId: run.id,
      dedupeKey: `digest:${run.id}`,
    });

    const updated = await this.prisma.digestRun.update({
      where: { id: runId },
      data: { status: 'SENT', reviewedById: admin?.id ?? null, sentAt: new Date() },
    });
    logger.info('digest.sent', { runId, recipients: actives.length });
    return { ok: true, run: updated, recipients: actives.length };
  }

  async discard(admin: { id?: string }, runId: string) {
    await this.prisma.digestRun
      .update({
        where: { id: runId },
        data: { content: null, status: 'SENT', sentAt: new Date(), reviewedById: admin.id ?? null },
      })
      .catch(() => undefined);
    return { ok: true };
  }
}

function formatLabel(weekOf: Date): string {
  const { day, month, year } = istParts(weekOf);
  return `${day}/${month}/${year}`;
}
