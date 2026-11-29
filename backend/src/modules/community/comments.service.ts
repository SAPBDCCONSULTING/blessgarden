import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { isPostingRestricted, UserContext } from '../../common/user-context';
import { NotificationsService } from '../notifications/notifications.service';
import { SettingsService } from '../settings/settings.service';
import { isModeration } from './posts.service';

/** Comments (one reply level) and content reports (BRD 6.3, 6.5). */
@Injectable()
export class CommentsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    private settings: SettingsService,
  ) {}

  async add(user: UserContext, postId: string, body: string, parentId?: string) {
    if (isPostingRestricted(user)) throw ApiError.forbidden('You have been restricted from commenting.');
    const post = await this.prisma.communityPost.findUnique({ where: { id: postId } });
    if (!post || post.status !== 'PUBLISHED') throw ApiError.notFound('Post');
    if (post.lockedAt) throw ApiError.conflict('This discussion is locked.');

    const comment = await this.prisma.comment.create({
      data: { postId, authorId: user.id, body: body.trim(), parentId: parentId ?? null },
    });
    if (post.authorId !== user.id) {
      await this.notifications.create({
        userId: post.authorId,
        typeKey: 'community.reply',
        title: 'New reply on your post',
        body: `${user.fullName} replied to "${post.title}".`,
        link: `/community/${post.id}`,
        entityType: 'Comment',
        entityId: comment.id,
        dedupeKey: `comment:${comment.id}:${post.authorId}`,
      });
    }
    return comment;
  }

  list(postId: string) {
    return this.prisma.comment.findMany({
      where: { postId, status: 'PUBLISHED' },
      orderBy: { createdAt: 'asc' },
      include: {
        author: { select: { id: true, fullName: true, profile: { select: { photoFileId: true } } } },
        replies: { include: { author: { select: { fullName: true } } }, orderBy: { createdAt: 'asc' } },
      },
      take: 200,
    });
  }

  async remove(user: UserContext, commentId: string) {
    const comment = await this.prisma.comment.findUnique({ where: { id: commentId } });
    if (!comment) throw ApiError.notFound('Comment');
    if (comment.authorId !== user.id && !isModeration(user)) throw ApiError.forbidden();
    await this.prisma.comment.update({ where: { id: commentId }, data: { status: 'REMOVED' } });
    return { ok: true };
  }

  /** Report content; configurable report threshold auto-hides posts (BRD 6.5). */
  async report(
    user: UserContext,
    targetType: 'POST' | 'COMMENT' | 'LISTING',
    targetId: string,
    reason: string,
    note?: string,
  ) {
    const report = await this.prisma.contentReport.create({
      data: { reporterId: user.id, targetType, targetId, reason: reason as never, note },
    });
    const settings = await this.settings.getSettings();
    const count = await this.prisma.contentReport.count({ where: { targetType, targetId, status: 'PENDING' } });
    if (targetType === 'POST' && count >= settings.moderationReportThreshold) {
      await this.prisma.communityPost
        .update({ where: { id: targetId }, data: { status: 'HIDDEN', hiddenReason: `auto-hidden after ${count} reports` } })
        .catch(() => undefined);
    }
    await this.notifications.notifyRoleHolders(['moderator', 'committee_admin', 'super_admin'], {
      typeKey: 'moderation.update',
      title: 'New content report',
      body: `${reason} · ${targetType.toLowerCase()}.`,
      link: '/admin/moderation',
      entityType: 'ContentReport',
      entityId: report.id,
      dedupeKey: `report:${report.id}`,
    });
    return report;
  }

  /** mention-list of open reports for the moderation queue (read elsewhere). */
  openReports() {
    return this.prisma.contentReport.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }
}