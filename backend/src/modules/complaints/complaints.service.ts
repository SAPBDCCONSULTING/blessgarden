import { Injectable } from '@nestjs/common';
import { Prisma, ComplaintStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { ComplaintAiService } from '../ai/complaint-ai.service';
import { NotificationsService } from '../notifications/notifications.service';
import { assertTransition, TransitionActor } from './complaint-states';

export interface CreateComplaintInput {
  title: string;
  description: string;
  categoryKey?: string;
  locationKey?: string;
  visibility: 'PRIVATE' | 'COMMUNITY';
  urgency: 'LOW' | 'MEDIUM' | 'HIGH';
  involvesHouseholdId?: string;
  involvesNote?: string;
  fileIds?: string[];
}

/** Resident side of the complaint system (BRD 8.4, 8.7). */
@Injectable()
export class ComplaintsService {
  constructor(
    private prisma: PrismaService,
    private ai: ComplaintAiService,
    private notifications: NotificationsService,
  ) {}

  async create(user: UserContext, input: CreateComplaintInput) {
    const category = input.categoryKey ? await this.prisma.complaintCategory.findUnique({ where: { key: input.categoryKey } }) : null;
    const location = input.locationKey ? await this.prisma.complaintLocation.findUnique({ where: { key: input.locationKey } }) : null;
    const settings = await this.prisma.communitySettings.findUnique({ where: { id: 1 } });
    const slaHours = category?.defaultResolutionHours ?? settings?.defaultSlaHours ?? 72;

    const complaint = await this.prisma.complaint.create({
      data: {
        reporterId: user.id,
        categoryId: category?.id ?? null,
        locationId: location?.id ?? null,
        title: input.title.trim(),
        description: input.description.trim(),
        visibility: input.visibility,
        urgency: input.urgency,
        involvesHouseholdId: input.involvesHouseholdId ?? null,
        involvesNote: input.involvesNote ?? null,
        slaHours,
        updates: {
          create: {
            type: 'STATUS_CHANGE', system: true, toStatus: 'SUBMITTED',
            byId: user.id, byName: user.fullName, body: 'Complaint reported.',
          },
        },
      },
    });
    if (input.fileIds?.length) {
      await this.prisma.fileObject.updateMany({
        where: { id: { in: input.fileIds }, uploaderId: user.id },
        data: { linkType: 'COMPLAINT', linkId: complaint.id },
      });
    }

    // AI assists — suggestions only, never consequential (BRD 14.3).
    const cats = await this.prisma.complaintCategory.findMany({ where: { active: true } });
    void this.ai.classifyComplaint(user.id, input.description, cats).catch(() => undefined);
    void this.ai.suggestPriority(user.id, {
      title: complaint.title, description: complaint.description, urgency: input.urgency, category: category?.nameEn ?? 'other',
    }).catch(() => undefined);

    await this.notifications.notifyRoleHolders(['committee_admin', 'super_admin'], {
      typeKey: 'complaint.status',
      title: 'New complaint reported',
      body: `${complaint.title} (${complaint.visibility === 'COMMUNITY' ? 'shared' : 'private'}).`,
      link: `/admin/complaints/${complaint.id}`,
      entityType: 'Complaint', entityId: complaint.id,
      dedupeKey: `complaint-new:${complaint.id}`,
    });
    return complaint;
  }

  async listMine(user: UserContext, status?: string) {
    const where: Prisma.ComplaintWhereInput = { reporterId: user.id };
    if (status) where.status = status as ComplaintStatus;
    const items = await this.prisma.complaint.findMany({
      where, orderBy: { createdAt: 'desc' }, take: 100,
      include: { category: true, location: true },
    });
    return { wrapped: true as const, data: { items } };
  }

  /** Shared issues — personal info never exposed (BRD 8.5). */
  async listShared(status?: string) {
    const where: Prisma.ComplaintWhereInput = {
      visibility: 'COMMUNITY',
      status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED'] },
    };
    if (status) where.status = status as ComplaintStatus;
    const items = await this.prisma.complaint.findMany({
      where, orderBy: { updatedAt: 'desc' }, take: 100,
      include: { category: true, location: true, _count: { select: { followers: true } } },
    });
    return {
      wrapped: true as const,
      data: { items: items.map(({ involvesHouseholdId, involvesNote, reporterId, ...c }) => ({ ...c, reporterId: undefined })) },
    };
  }

  async get(user: UserContext, id: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: {
        category: true, location: true,
        reporter: { select: { id: true, fullName: true } },
        updates: { orderBy: { createdAt: 'asc' } },
        comments: {
          where: { isInternal: false }, orderBy: { createdAt: 'asc' },
          include: { author: { select: { id: true, fullName: true } } },
        },
        followers: { select: { userId: true } },
        _count: { select: { followers: true } },
      },
    });
    if (!complaint) throw ApiError.notFound('Complaint');
    const isReporter = complaint.reporterId === user.id;
    const isAdmin = user.permissionKeys.has('complaints.viewAll');
    if (!isReporter && !isAdmin && complaint.visibility !== 'COMMUNITY') {
      throw ApiError.notFound('Complaint'); // private — no existence leak
    }
    return complaint;
  }

  async addComment(user: UserContext, id: string, body: string) {
    const complaint = await this.prisma.complaint.findUnique({ where: { id } });
    if (!complaint) throw ApiError.notFound('Complaint');
    const isReporter = complaint.reporterId === user.id;
    const canView = isReporter || user.permissionKeys.has('complaints.manage') || complaint.visibility === 'COMMUNITY';
    if (!canView) throw ApiError.notFound('Complaint');

    const comment = await this.prisma.complaintComment.create({
      data: { complaintId: id, authorId: user.id, body: body.trim(), isInternal: false },
    });
    if (!isReporter) {
      await this.notifications.create({
        userId: complaint.reporterId, typeKey: 'complaint.comment',
        title: 'Update on your complaint', body: body.slice(0, 160),
        link: `/complaints/${id}`, entityType: 'Complaint', entityId: id,
        dedupeKey: `cc:${comment.id}`,
      });
    }
    return comment;
  }

  async follow(user: UserContext, id: string) {
    const complaint = await this.prisma.complaint.findUnique({ where: { id } });
    if (!complaint || complaint.visibility !== 'COMMUNITY') throw ApiError.notFound('Issue');
    const existing = await this.prisma.complaintFollow.findUnique({
      where: { complaintId_userId: { complaintId: id, userId: user.id } },
    });
    if (existing) {
      await this.prisma.complaintFollow.delete({ where: { id: existing.id } });
      return { following: false };
    }
    await this.prisma.complaintFollow.create({ data: { complaintId: id, userId: user.id } });
    return { following: true };
  }

  /** Resident confirms resolution or reopens (BRD 8.6). */
  async transition(user: UserContext, id: string, to: ComplaintStatus, body?: string) {
    const complaint = await this.prisma.complaint.findUnique({ where: { id } });
    if (!complaint || complaint.reporterId !== user.id) throw ApiError.notFound('Complaint');
    const actor: TransitionActor = 'RESIDENT';
    try {
      assertTransition(complaint.status, to, actor);
    } catch (err) {
      if ((err as Error & { code?: string }).code === 'INVALID_TRANSITION') {
        throw ApiError.badRequest((err as Error).message);
      }
      throw err;
    }
    const updated = await this.prisma.complaint.update({
      where: { id },
      data: {
        status: to,
        ...(to === 'RESOLVED' || to === 'CLOSED' ? { resolutionSummary: body } : {}),
        ...(to === 'CLOSED' ? { closedAt: new Date() } : {}),
        ...(to === 'REOPENED' ? { resolvedAt: null } : {}),
      },
    });
    await this.prisma.complaintUpdate.create({
      data: {
        complaintId: id, type: 'STATUS_CHANGE', byId: user.id, byName: user.fullName,
        fromStatus: complaint.status, toStatus: to, body,
      },
    });
    await this.notifications.notifyRoleHolders(['committee_admin', 'super_admin'], {
      typeKey: 'complaint.status',
      title: 'Complaint updated by resident',
      body: `Status changed to ${to.replace(/_/g, ' ').toLowerCase()}.`,
      link: `/admin/complaints/${id}`,
      entityType: 'Complaint', entityId: id,
      dedupeKey: `complaint-transition:${id}:${to}`,
    });
    return updated;
  }
}