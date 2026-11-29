import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { isPostingRestricted, UserContext } from '../../common/user-context';
import { nextCursorOf } from '../../common/utils/pagination';
import { ContentAiService } from '../ai/content-ai.service';

export interface PostQuery {
  categoryKey?: string;
  q?: string;
  after?: string;
  take?: number;
  mine?: boolean;
}

export interface CreatePollInput {
  title: string;
  description?: string;
  options: string[];
  multi?: boolean;
  household?: boolean;
  anonymous?: boolean;
  committeeOnly?: boolean;
  showResults?: 'SHOW_ALWAYS' | 'AFTER_VOTE' | 'AFTER_CLOSE';
  deadline?: string;
  decision?: boolean;
  quorum?: number;
}

/** Community posts, reactions and bookmarks (BRD 6). */
@Injectable()
export class PostsService {
  constructor(
    private prisma: PrismaService,
    private ai: ContentAiService,
  ) {}

  async list(user: UserContext, opts: PostQuery) {
    const where: Prisma.CommunityPostWhereInput = {
      status: 'PUBLISHED',
      ...(opts.mine ? { authorId: user.id } : {}),
      ...(opts.categoryKey ? { category: { key: opts.categoryKey } } : {}),
    };
    if (opts.q) {
      where.OR = [
        { title: { contains: opts.q, mode: 'insensitive' } },
        { body: { contains: opts.q, mode: 'insensitive' } },
      ];
    }
    if (opts.after) {
      const c = decode(opts.after);
      where.OR = [...(where.OR ?? []), { createdAt: { lt: c.t } }, { createdAt: c.t, id: { lt: c.id } }] as never;
    }
    const take = Math.min(opts.take ?? 20, 50);
    const items = await this.prisma.communityPost.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
      include: {
        author: { select: { id: true, fullName: true, profile: { select: { photoFileId: true } } } },
        category: true,
        _count: { select: { comments: true, reactions: true } },
        poll: { select: { id: true } },
      },
    });
    return {
      wrapped: true as const,
      data: {
        items: items.map(({ poll, ...rest }) => ({ ...rest, hasPoll: !!poll })),
        nextCursor: nextCursorOf(items),
      },
    };
  }

  async get(user: UserContext, id: string) {
    const post = await this.prisma.communityPost.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, fullName: true, profile: { select: { photoFileId: true, designation: true } } } },
        category: true,
        poll: { include: { options: { include: { _count: { select: { votes: true } } } } } },
        _count: { select: { comments: true, reactions: true } },
      },
    });
    if (!post || (post.status !== 'PUBLISHED' && post.authorId !== user.id && !isModeration(user))) {
      throw ApiError.notFound('Post');
    }
    const [myReaction, myBookmark] = await Promise.all([
      this.prisma.reaction.findFirst({ where: { userId: user.id, postId: id } }),
      this.prisma.bookmark.findUnique({ where: { userId_postId: { userId: user.id, postId: id } } }),
    ]);
    return { ...post, myReactionKind: myReaction?.kind ?? null, bookmarked: !!myBookmark };
  }

  async create(user: UserContext, data: { title: string; body: string; categoryKey?: string; fileIds?: string[]; poll?: CreatePollInput }) {
    if (isPostingRestricted(user)) throw ApiError.forbidden('You have been restricted from posting. Contact the committee.');
    const category = data.categoryKey ? await this.prisma.postCategory.findUnique({ where: { key: data.categoryKey } }) : null;
    if (data.categoryKey && !category) throw ApiError.badRequest('Unknown category.');

    const post = await this.prisma.communityPost.create({
      data: {
        authorId: user.id,
        title: data.title.trim(),
        body: data.body.trim(),
        categoryId: category?.id ?? null,
        ...(data.poll
          ? {
              poll: {
                create: {
                  title: data.poll.title,
                  description: data.poll.description,
                  selection: data.poll.multi ? 'MULTIPLE' : 'SINGLE',
                  counting: data.poll.household ? 'PER_HOUSEHOLD' : 'PER_PERSON',
                  isAnonymous: data.poll.anonymous ?? false,
                  isCommitteeOnly: data.poll.committeeOnly ?? false,
                  showResults: data.poll.showResults ?? 'AFTER_CLOSE',
                  deadline: data.poll.deadline ? new Date(data.poll.deadline) : undefined,
                  type: data.poll.decision ? 'COMMITTEE_DECISION' : 'STANDARD',
                  quorum: data.poll.quorum,
                  createdById: user.id,
                  options: { create: data.poll.options.map((text, i) => ({ text, sortOrder: i })) },
                },
              },
            }
          : {}),
      },
    });
    if (data.fileIds?.length) {
      await this.prisma.fileObject.updateMany({
        where: { id: { in: data.fileIds }, uploaderId: user.id },
        data: { linkType: 'POST', linkId: post.id },
      });
    }
    // content_flagging → moderation queue only (BRD 14.4).
    const flag = await this.ai.flagContent(user.id, `${data.title}\n${data.body}`);
    if (flag?.value?.flags?.length) {
      await this.prisma.communityPost
        .update({ where: { id: post.id }, data: { isAiFlagged: true, aiFlagReason: 'AI flagged for moderation review' } })
        .catch(() => undefined);
    }
    return post;
  }

  async update(user: UserContext, id: string, data: { title?: string; body?: string; categoryKey?: string }) {
    const post = await this.prisma.communityPost.findUnique({ where: { id } });
    if (!post || post.authorId !== user.id) throw ApiError.forbidden();
    if (post.lockedAt) throw ApiError.conflict('This discussion is locked.');
    const category = data.categoryKey ? await this.prisma.postCategory.findUnique({ where: { key: data.categoryKey } }) : null;
    return this.prisma.communityPost.update({
      where: { id },
      data: {
        ...(data.title ? { title: data.title.trim() } : {}),
        ...(data.body ? { body: data.body.trim() } : {}),
        ...(data.categoryKey ? { categoryId: category?.id ?? null } : {}),
      },
    });
  }

  async remove(user: UserContext, id: string) {
    const post = await this.prisma.communityPost.findUnique({ where: { id } });
    if (!post) throw ApiError.notFound('Post');
    if (post.authorId !== user.id && !isModeration(user)) throw ApiError.forbidden();
    await this.prisma.communityPost.update({
      where: { id },
      data: { status: 'REMOVED', hiddenReason: post.authorId === user.id ? 'deleted by author' : 'removed by moderator' },
    });
    return { ok: true };
  }

  async react(user: UserContext, postId: string, kind: string) {
    const existing = await this.prisma.reaction.findFirst({ where: { userId: user.id, postId, kind } });
    if (existing) {
      await this.prisma.reaction.delete({ where: { id: existing.id } });
      return { ok: true, active: false };
    }
    await this.prisma.reaction.create({ data: { userId: user.id, postId, kind } });
    return { ok: true, active: true };
  }

  async toggleBookmark(user: UserContext, postId: string) {
    const existing = await this.prisma.bookmark.findUnique({
      where: { userId_postId: { userId: user.id, postId } },
    });
    if (existing) {
      await this.prisma.bookmark.delete({ where: { id: existing.id } });
      return { bookmarked: false };
    }
    await this.prisma.bookmark.create({ data: { userId: user.id, postId } });
    return { bookmarked: true };
  }

  bookmarks(user: UserContext) {
    return this.prisma.bookmark.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      include: { post: { include: { author: { select: { fullName: true } }, _count: { select: { comments: true } } } } },
      take: 100,
    });
  }

  myPosts(user: UserContext) {
    return this.list(user, { mine: true, take: 50 });
  }
}

function decode(cursor: string): { t: Date; id: string } {
  try {
    const { t, id } = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    return { t: new Date(t), id };
  } catch {
    return { t: new Date(0), id: '' };
  }
}

export function isModeration(user: UserContext): boolean {
  return user.isModerator || user.isCommitteeAdmin || user.isSuperAdmin;
}