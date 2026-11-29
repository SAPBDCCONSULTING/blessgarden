import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { audit } from '../../common/audit-helpers';

/** Content moderation queue + actions (BRD 6.5, 15.7). */
@Injectable()
export class ModerationService {
  constructor(private prisma: PrismaService) {}

  /** Open reports + AI flags, merged into one review queue. */
  async queue() {
    const [reports, aiFlags] = await Promise.all([
      this.prisma.contentReport.findMany({
        where: { status: 'PENDING' }, orderBy: { createdAt: 'desc' }, take: 300,
      }),
      this.prisma.communityPost.findMany({
        where: { isAiFlagged: true, status: { not: 'REMOVED' } },
        orderBy: { createdAt: 'desc' }, take: 100,
        include: { author: { select: { id: true, fullName: true } } },
      }),
    ]);
    return {
      reports,
      aiFlags: aiFlags.map((p) => ({ id: p.id, title: p.title, reason: p.aiFlagReason, author: p.author, createdAt: p.createdAt })),
    };
  }

  /** Resolve a report: action + recorded reason (BRD 6.5). */
  async reviewReport(user: UserContext, reportId: string, action: 'ACTIONED' | 'DISMISSED', note?: string) {
    const report = await this.prisma.contentReport.findUnique({ where: { id: reportId } });
    if (!report) throw ApiError.notFound('Report');
    await this.prisma.contentReport.update({
      where: { id: reportId },
      data: { status: action, reviewedById: user.id, reviewedAt: new Date(), reviewNote: note },
    });
    await this.prisma.moderationAction.create({
      data: {
        targetType: report.targetType, targetId: report.targetId,
        action: action === 'ACTIONED' ? 'HIDE' : 'DISMISS_REPORT', byId: user.id, reason: note ?? 'reviewed',
      },
    });
    await audit(this.prisma, {
      action: 'moderation.review-report', byId: user.id, byName: user.fullName,
      targetType: 'ContentReport', targetId: reportId, after: { status: action }, reason: note,
    });
    return { ok: true };
  }

  async hidePost(user: UserContext, postId: string, reason: string) {
    await this.prisma.communityPost.update({
      where: { id: postId }, data: { status: 'HIDDEN', hiddenReason: reason },
    });
    await this.prisma.moderationAction.create({
      data: { targetType: 'POST', targetId: postId, action: 'HIDE', byId: user.id, reason },
    });
    await audit(this.prisma, {
      action: 'moderation.hide-post', byId: user.id, byName: user.fullName,
      targetType: 'CommunityPost', targetId: postId, reason,
    });
    return { ok: true };
  }

  async removePost(user: UserContext, postId: string, reason: string) {
    await this.prisma.communityPost.update({
      where: { id: postId }, data: { status: 'REMOVED', hiddenReason: reason },
    });
    await this.prisma.moderationAction.create({
      data: { targetType: 'POST', targetId: postId, action: 'REMOVE', byId: user.id, reason },
    });
    await audit(this.prisma, {
      action: 'moderation.remove-post', byId: user.id, byName: user.fullName,
      targetType: 'CommunityPost', targetId: postId, reason,
    });
    return { ok: true };
  }

  async restorePost(user: UserContext, postId: string, reason = 'restored') {
    await this.prisma.communityPost.update({
      where: { id: postId }, data: { status: 'PUBLISHED', hiddenReason: null, isAiFlagged: false },
    });
    await this.prisma.moderationAction.create({
      data: { targetType: 'POST', targetId: postId, action: 'RESTORE', byId: user.id, reason },
    });
    await audit(this.prisma, {
      action: 'moderation.restore-post', byId: user.id, byName: user.fullName,
      targetType: 'CommunityPost', targetId: postId,
    });
    return { ok: true };
  }

  async lockPost(user: UserContext, postId: string, lock: boolean) {
    await this.prisma.communityPost.update({ where: { id: postId }, data: { lockedAt: lock ? new Date() : null } });
    await this.prisma.moderationAction.create({
      data: { targetType: 'POST', targetId: postId, action: lock ? 'LOCK' : 'UNLOCK', byId: user.id, reason: lock ? 'locked' : 'unlocked' },
    });
    return { ok: true };
  }

  actionsLog() {
    return this.prisma.moderationAction.findMany({ orderBy: { createdAt: 'desc' }, take: 300 });
  }
}