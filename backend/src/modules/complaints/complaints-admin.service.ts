import { Injectable } from '@nestjs/common';
import { Prisma, ComplaintStatus } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { audit } from '../../common/audit-helpers';
import { NotificationsService } from '../notifications/notifications.service';
import { assertTransition, ACTIVE_STATUSES } from './complaint-states';

/** Admin side of complaints (BRD 8.6, 8.8, 8.9). */
@Injectable()
export class ComplaintsAdminService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  /** Households belonging to this admin — used for conflict-of-interest. */
  private async adminHouseholds(admin: UserContext): Promise<string[]> {
    const memberships = await this.prisma.householdMember.findMany({
      where: { userId: admin.id, leftAt: null },
      select: { householdId: true },
    });
    return memberships.map((m) => m.householdId);
  }

  async list(admin: UserContext, filters: { q?: string; status?: string; categoryKey?: string; locationKey?: string; overdue?: boolean }) {
    const where: Prisma.ComplaintWhereInput = {};
    if (filters.status) where.status = filters.status as ComplaintStatus;
    if (filters.categoryKey) where.category = { key: filters.categoryKey };
    if (filters.locationKey) where.location = { key: filters.locationKey };
    if (filters.overdue) where.isOverdue = true;
    if (filters.q) {
      where.OR = [
        { title: { contains: filters.q, mode: 'insensitive' } },
        { description: { contains: filters.q, mode: 'insensitive' } },
      ];
    }

    const households = await this.adminHouseholds(admin);
    let items = await this.prisma.complaint.findMany({
      where, orderBy: [{ isOverdue: 'desc' }, { createdAt: 'desc' }], take: 300,
      include: { category: true, location: true, reporter: { select: { id: true, fullName: true } } },
    });

    // Conflict of interest (BRD 3.4): hide linked complaints from this admin.
    if (households.length > 0) {
      items = items.filter(
        (c) => c.reporterId === admin.id || !c.involvesHouseholdId || !households.includes(c.involvesHouseholdId),
      );
    }
    return { items };
  }

  async get(admin: UserContext, id: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: {
        category: true, location: true,
        reporter: { select: { id: true, fullName: true, phone: true } },
        involvesHousehold: { include: { members: { where: { leftAt: null }, include: { user: { select: { fullName: true, phone: true } } } } } },
        updates: { orderBy: { createdAt: 'asc' } },
        comments: { orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, fullName: true, roles: { select: { key: true } } } } } },
        assignments: { orderBy: { createdAt: 'desc' }, include: { assignee: { select: { id: true, fullName: true } }, contact: true } },
        followers: true,
      },
    });
    if (!complaint) throw ApiError.notFound('Complaint');
    if (complaint.reporterId !== admin.id && complaint.involvesHouseholdId) {
      const households = await this.adminHouseholds(admin);
      if (households.includes(complaint.involvesHouseholdId)) throw ApiError.notFound('Complaint');
    }
    return complaint;
  }

  async transition(admin: UserContext, id: string, to: ComplaintStatus, body?: string) {
    const complaint = await this.prisma.complaint.findUnique({ where: { id } });
    if (!complaint) throw ApiError.notFound('Complaint');
    try {
      assertTransition(complaint.status, to, 'ADMIN');
    } catch (err) {
      if ((err as Error & { code?: string }).code === 'INVALID_TRANSITION') {
        throw ApiError.badRequest((err as Error).message);
      }
      throw err;
    }
    if (to === 'CLOSED' && complaint.status !== 'RESOLVED' && !body) {
      throw ApiError.badRequest('A reason is required when closing a complaint (invalid or duplicate).');
    }
    const updated = await this.prisma.complaint.update({
      where: { id },
      data: {
        status: to,
        ...(to === 'RESOLVED' ? { resolvedAt: new Date(), resolutionSummary: body } : {}),
        ...(to === 'CLOSED' ? { closedAt: new Date(), resolutionSummary: body } : {}),
        ...(to === 'REOPENED' ? { resolvedAt: null } : {}),
        ...(to === 'AWAITING_INFORMATION' ? { requestedInfoAt: new Date() } : {}),
        isOverdue: false,
      },
    });
    await this.prisma.complaintUpdate.create({
      data: {
        complaintId: id, type: 'STATUS_CHANGE', byId: admin.id, byName: admin.fullName,
        fromStatus: complaint.status, toStatus: to, body,
      },
    });
    await this.notifications.create({
      userId: complaint.reporterId, typeKey: 'complaint.status',
      title: 'Complaint status updated',
      body: `Your complaint is now ${to.replace(/_/g, ' ').toLowerCase()}.`,
      link: `/complaints/${id}`, entityType: 'Complaint', entityId: id,
      dedupeKey: `complaint:${id}:${to}`,
    });
    await audit(this.prisma, {
      action: 'complaint.status', byId: admin.id, byName: admin.fullName,
      targetType: 'Complaint', targetId: id,
      before: { status: complaint.status }, after: { status: to }, reason: body,
    });
    return updated;
  }

  async addInternalNote(admin: UserContext, id: string, note: string) {
    const complaint = await this.prisma.complaint.findUnique({ where: { id } });
    if (!complaint) throw ApiError.notFound('Complaint');
    await this.prisma.complaintComment.create({
      data: { complaintId: id, authorId: admin.id, body: note.trim(), isInternal: true },
    });
    return { ok: true };
  }

  async assign(admin: UserContext, id: string, data: { userId?: string; contactId?: string; note?: string }) {
    const complaint = await this.prisma.complaint.findUnique({ where: { id } });
    if (!complaint) throw ApiError.notFound('Complaint');
    await this.prisma.complaintAssignment.create({
      data: {
        complaintId: id,
        assigneeUserId: data.userId ?? null,
        contactId: data.contactId ?? null,
        assignedById: admin.id,
        note: data.note,
      },
    });
    if (complaint.status === 'SUBMITTED' || complaint.status === 'UNDER_REVIEW') {
      await this.transition(admin, id, 'ASSIGNED', 'Assigned to a responsible party.');
    }
    return { ok: true };
  }

  async linkDuplicate(admin: UserContext, parentId: string, duplicateId: string) {
    if (parentId === duplicateId) throw ApiError.badRequest('A complaint cannot be linked to itself.');
    const [parent, dup] = await Promise.all([
      this.prisma.complaint.findUnique({ where: { id: parentId } }),
      this.prisma.complaint.findUnique({ where: { id: duplicateId } }),
    ]);
    if (!parent || !dup) throw ApiError.notFound('Complaint');
    const link = await this.prisma.complaintLink.create({
      data: { parentComplaintId: parentId, duplicateComplaintId: duplicateId, linkedById: admin.id },
    });
    // Merge supporters of the duplicate into the parent (BRD 8.8).
    await this.prisma.complaintFollow.updateMany({ where: { complaintId: duplicateId }, data: { complaintId: parentId } }).catch(() => undefined);
    await audit(this.prisma, {
      action: 'complaint.link-duplicate', byId: admin.id, byName: admin.fullName,
      targetType: 'Complaint', targetId: parentId, after: { duplicateId },
    });
    return link;
  }

  async dashboard() {
    const counts = await this.prisma.complaint.groupBy({ by: ['status'], _count: { _all: true }, orderBy: { _count: { status: 'desc' } } });
    const byStatus = Object.fromEntries(counts.map((c) => [c.status, c._count._all]));
    const overdue = await this.prisma.complaint.count({ where: { isOverdue: true, status: { in: ACTIVE_STATUSES } } });
    const topCategories = await this.prisma.complaint.groupBy({
      by: ['categoryId'], _count: { _all: true }, orderBy: { _count: { categoryId: 'desc' } }, take: 5,
    });
    const topLocations = await this.prisma.complaint.groupBy({
      by: ['locationId'], _count: { _all: true }, orderBy: { _count: { locationId: 'desc' } }, take: 5,
    });
    return { byStatus, overdue, topCategories, topLocations };
  }

  /** Hourly SLA sweep (BRD 19.4): mark overdue, auto-close resolved/awaiting. */
  async slaSweep(): Promise<number> {
    const now = new Date();
    let changed = 0;

    const overdue = await this.prisma.complaint.findMany({
      where: { isOverdue: false, status: { in: ACTIVE_STATUSES } },
    });
    for (const c of overdue) {
      if (new Date(c.createdAt.getTime() + c.slaHours * 3_600_000) < now) {
        await this.prisma.complaint.update({ where: { id: c.id }, data: { isOverdue: true } });
        changed += 1;
      }
    }

    const resolved = await this.prisma.complaint.findMany({
      where: { status: 'RESOLVED', resolvedAt: { lte: new Date(now.getTime() - 7 * 86_400_000) } },
    });
    for (const c of resolved) {
      await this.prisma.complaint.update({ where: { id: c.id }, data: { status: 'CLOSED', closedAt: now } });
      await this.prisma.complaintUpdate.create({
        data: { complaintId: c.id, type: 'SYSTEM', system: true, fromStatus: 'RESOLVED', toStatus: 'CLOSED', body: 'Auto-closed after 7 days.' },
      });
      changed += 1;
    }

    const awaiting = await this.prisma.complaint.findMany({
      where: { status: 'AWAITING_INFORMATION', requestedInfoAt: { lte: new Date(now.getTime() - 3 * 86_400_000) } },
    });
    for (const c of awaiting) {
      await this.prisma.complaint.update({ where: { id: c.id }, data: { status: 'CLOSED', closedAt: now } });
      await this.prisma.complaintUpdate.create({
        data: { complaintId: c.id, type: 'SYSTEM', system: true, fromStatus: 'AWAITING_INFORMATION', toStatus: 'CLOSED', body: 'Closed — no reply received.' },
      });
      changed += 1;
    }
    return changed;
  }
}