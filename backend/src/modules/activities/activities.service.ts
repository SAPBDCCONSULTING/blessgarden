import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { ApiError } from '../../common/http-errors';
import { UserContext } from '../../common/user-context';
import { audit } from '../../common/audit-helpers';
import { NotificationsService } from '../notifications/notifications.service';

export interface ActivityInput {
  title: string;
  description: string;
  categoryKey?: string;
  startsAt: string;
  endsAt?: string;
  location?: string;
  organizer?: string;
  participationInfo?: string;
  requiresRsvp?: boolean;
  requiresVolunteers?: boolean;
  volunteerSlots?: { title: string; description?: string; capacity: number }[];
}

/** Activities and community events (BRD 9). */
@Injectable()
export class ActivitiesService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  list(filters: { upcoming?: boolean; past?: boolean; categoryKey?: string; from?: string; to?: string }) {
    const where: Prisma.ActivityWhereInput = {};
    if (filters.categoryKey) where.category = { key: filters.categoryKey };
    const now = new Date();
    if (filters.upcoming) where.status = 'SCHEDULED';
    if (filters.past) where.status = { in: ['COMPLETED'] };
    if (filters.upcoming === undefined && filters.past === undefined) {
      where.status = 'SCHEDULED';
      where.startsAt = { gte: addDays(now, -1) };
    }
    if (filters.from) where.startsAt = { ...(where.startsAt as object), gte: new Date(filters.from) };
    if (filters.to) where.startsAt = { ...(where.startsAt as object), lte: new Date(filters.to) };

    return this.prisma.activity.findMany({
      where,
      orderBy: { startsAt: filters.past ? 'desc' : 'asc' },
      include: {
        category: true,
        _count: { select: { registrations: true, volunteerSlots: true } },
      },
      take: 100,
    });
  }

  async get(user: UserContext, id: string) {
    const activity = await this.prisma.activity.findUnique({
      where: { id },
      include: {
        category: true,
        registrations: true,
        volunteerSlots: { include: { volunteers: true } },
        volunteers: true,
      },
    });
    if (!activity) throw ApiError.notFound('Activity');
    const myReg = activity.registrations.find((r) => r.userId === user.id);
    const going = await this.prisma.activityRegistration.count({ where: { activityId: id, status: 'GOING' } });
    return {
      ...activity,
      registrations: undefined, volunteers: undefined,
      goingCount: going,
      myStatus: myReg?.status ?? null,
      slotSignups: activity.volunteerSlots.map((s) => ({
        ...s, taken: activity.volunteers.filter((v) => v.slotId === s.id).length,
      })),
      myVolunteerSlotId: activity.volunteers.find((v) => v.userId === user.id)?.slotId ?? null,
    };
  }

  async rsvp(user: UserContext, id: string, going: boolean) {
    const activity = await this.prisma.activity.findUnique({ where: { id } });
    if (!activity) throw ApiError.notFound('Activity');
    if (activity.status !== 'SCHEDULED') throw ApiError.conflict('This event is not open for RSVPs.');
    const existing = await this.prisma.activityRegistration.findUnique({
      where: { activityId_userId: { activityId: id, userId: user.id } },
    });
    if (existing) {
      await this.prisma.activityRegistration.update({
        where: { id: existing.id }, data: { status: going ? 'GOING' : 'CANCELLED' },
      });
      return { status: going ? 'GOING' : 'CANCELLED' };
    }
    await this.prisma.activityRegistration.create({
      data: { activityId: id, userId: user.id, status: going ? 'GOING' : 'CANCELLED' },
    });
    return { status: going ? 'GOING' : 'CANCELLED' };
  }

  async volunteer(user: UserContext, id: string, slotId: string | null) {
    const activity = await this.prisma.activity.findUnique({ where: { id } });
    if (!activity) throw ApiError.notFound('Activity');
    const existing = await this.prisma.activityVolunteer.findUnique({
      where: { activityId_userId: { activityId: id, userId: user.id } },
    });
    if (slotId === null) {
      if (existing) await this.prisma.activityVolunteer.delete({ where: { id: existing.id } });
      return { volunteering: false };
    }
    if (existing) {
      await this.prisma.activityVolunteer.update({ where: { id: existing.id }, data: { slotId } });
    } else {
      await this.prisma.activityVolunteer.create({ data: { activityId: id, userId: user.id, slotId } });
    }
    return { volunteering: true, slotId };
  }

  async suggest(user: UserContext, dto: { title: string; description: string; categoryKey?: string; proposedFor?: string }) {
    const suggestion = await this.prisma.activitySuggestion.create({
      data: {
        userId: user.id, title: dto.title.trim(), description: dto.description.trim(),
        categoryId: dto.categoryKey ? undefined : undefined,
        proposedFor: dto.proposedFor ? new Date(dto.proposedFor) : null,
      },
    });
    await this.notifications.notifyRoleHolders(['committee_admin', 'super_admin'], {
      typeKey: 'activity.update', title: 'New activity suggestion',
      body: `“${suggestion.title}” was suggested.`, link: '/admin/activities',
      entityType: 'ActivitySuggestion', entityId: suggestion.id, dedupeKey: `suggestion:${suggestion.id}`,
    });
    return suggestion;
  }

  mySuggestions(user: UserContext) {
    return this.prisma.activitySuggestion.findMany({
      where: { userId: user.id }, orderBy: { createdAt: 'desc' },
    });
  }

  // ----- admin functions (BRD 9.8) -----

  async adminCreate(admin: UserContext, input: ActivityInput) {
    const category = input.categoryKey ? await this.prisma.activityCategory.findUnique({ where: { key: input.categoryKey } }) : null;
    const activity = await this.prisma.activity.create({
      data: {
        createdById: admin.id,
        title: input.title.trim(),
        description: input.description.trim(),
        categoryId: category?.id ?? null,
        startsAt: new Date(input.startsAt),
        endsAt: input.endsAt ? new Date(input.endsAt) : null,
        location: input.location?.trim(),
        organizer: input.organizer?.trim(),
        participationInfo: input.participationInfo?.trim(),
        requiresRsvp: input.requiresRsvp ?? false,
        requiresVolunteers: input.requiresVolunteers ?? false,
        volunteerSlots: input.volunteerSlots?.length
          ? { create: input.volunteerSlots.map((s) => ({ title: s.title, description: s.description, capacity: s.capacity })) }
          : undefined,
      },
    });
    await audit(this.prisma, {
      action: 'activity.create', byId: admin.id, byName: admin.fullName,
      targetType: 'Activity', targetId: activity.id, after: { title: activity.title },
    });
    return activity;
  }

  async adminUpdate(admin: UserContext, id: string, input: ActivityInput) {
    const category = input.categoryKey ? await this.prisma.activityCategory.findUnique({ where: { key: input.categoryKey } }) : null;
    const activity = await this.prisma.activity.update({
      where: { id },
      data: {
        title: input.title.trim(),
        description: input.description.trim(),
        categoryId: category?.id ?? null,
        startsAt: new Date(input.startsAt),
        endsAt: input.endsAt ? new Date(input.endsAt) : undefined,
        location: input.location?.trim(),
        organizer: input.organizer?.trim(),
        participationInfo: input.participationInfo?.trim(),
        requiresRsvp: input.requiresRsvp ?? false,
        requiresVolunteers: input.requiresVolunteers ?? false,
      },
    });
    await audit(this.prisma, {
      action: 'activity.update', byId: admin.id, byName: admin.fullName,
      targetType: 'Activity', targetId: id,
    });
    return activity;
  }

  async cancel(admin: UserContext, id: string, reason?: string) {
    const activity = await this.prisma.activity.update({
      where: { id }, data: { status: 'CANCELLED', cancelledReason: reason },
    });
    const going = await this.prisma.activityRegistration.findMany({
      where: { activityId: id, status: 'GOING' }, select: { userId: true },
    });
    await this.notifications.createMany(going.map((r) => r.userId), {
      typeKey: 'activity.update', title: 'Event cancelled',
      body: `“${activity.title}” has been cancelled.${reason ? ` Reason: ${reason}` : ''}`,
      link: `/activities/${id}`, entityType: 'Activity', entityId: id, dedupeKey: `activity-cancel:${id}`,
    });
    await audit(this.prisma, {
      action: 'activity.cancel', byId: admin.id, byName: admin.fullName,
      targetType: 'Activity', targetId: id, reason,
    });
    return activity;
  }

  async complete(admin: UserContext, id: string, summary?: string) {
    const activity = await this.prisma.activity.update({
      where: { id }, data: { status: 'COMPLETED', summary },
    });
    await audit(this.prisma, {
      action: 'activity.complete', byId: admin.id, byName: admin.fullName,
      targetType: 'Activity', targetId: id,
    });
    return activity;
  }

  async approveSuggestion(admin: UserContext, suggestionId: string) {
    const suggestion = await this.prisma.activitySuggestion.findUnique({ where: { id: suggestionId } });
    if (!suggestion) throw ApiError.notFound('Suggestion');
    if (suggestion.status !== 'PENDING') throw ApiError.conflict('This suggestion was already handled.');
    const activity = await this.prisma.activity.create({
      data: {
        createdById: admin.id, title: suggestion.title, description: suggestion.description,
        startsAt: suggestion.proposedFor ?? new Date(Date.now() + 7 * 86_400_000),
        status: 'SCHEDULED', suggestionId: suggestion.id,
      },
    });
    await this.prisma.activitySuggestion.update({
      where: { id: suggestionId }, data: { status: 'APPROVED', reviewedById: admin.id, decidedAt: new Date() },
    });
    await audit(this.prisma, {
      action: 'activity.suggestion.approve', byId: admin.id, byName: admin.fullName,
      targetType: 'ActivitySuggestion', targetId: suggestionId, after: { activityId: activity.id },
    });
    await this.notifications.create({
      userId: suggestion.userId, typeKey: 'activity.update',
      title: 'Your activity suggestion was approved', body: `“${suggestion.title}” is now scheduled.`,
      link: `/activities/${activity.id}`, entityType: 'Activity', entityId: activity.id,
      dedupeKey: `suggestion-approved:${suggestion.id}`,
    });
    return activity;
  }

  async rejectSuggestion(admin: UserContext, suggestionId: string, note?: string) {
    await this.prisma.activitySuggestion.update({
      where: { id: suggestionId }, data: { status: 'REJECTED', reviewedById: admin.id, decidedAt: new Date(), reviewNote: note },
    });
    await audit(this.prisma, {
      action: 'activity.suggestion.reject', byId: admin.id, byName: admin.fullName,
      targetType: 'ActivitySuggestion', targetId: suggestionId, reason: note,
    });
    return { ok: true };
  }

  suggestions() {
    return this.prisma.activitySuggestion.findMany({
      orderBy: { createdAt: 'desc' }, include: { user: { select: { id: true, fullName: true } } }, take: 100,
    });
  }

  // ----- park slot requests (BRD 9.6) -----

  async requestPark(user: UserContext, dto: { date: string; startTime: string; endTime: string; purpose: string; expectedGuests?: number }) {
    const request = await this.prisma.parkSlotRequest.create({
      data: {
        requestedById: user.id,
        date: new Date(dto.date),
        startTime: dto.startTime,
        endTime: dto.endTime,
        purpose: dto.purpose.trim(),
        expectedGuests: dto.expectedGuests,
      },
    });
    await this.notifications.notifyRoleHolders(['committee_admin', 'super_admin'], {
      typeKey: 'activity.update', title: 'New park slot request',
      body: `${user.fullName} requested the park for ${dto.date}.`, link: '/admin/park-requests',
      entityType: 'ParkSlotRequest', entityId: request.id, dedupeKey: `park:${request.id}`,
    });
    return request;
  }

  myParkRequests(user: UserContext) {
    return this.prisma.parkSlotRequest.findMany({ where: { requestedById: user.id }, orderBy: { createdAt: 'desc' } });
  }

  parkRequests(status?: string) {
    return this.prisma.parkSlotRequest.findMany({
      where: status ? { status: status as never } : {},
      orderBy: { date: 'asc' },
      include: { requestedBy: { select: { id: true, fullName: true, phone: true } } },
      take: 200,
    });
  }

  /** Overlap warning with existing approved park requests (BRD 9.6). */
  async parkOverlaps(date: Date, startTime: string, endTime: string) {
    const requests = await this.prisma.parkSlotRequest.findMany({
      where: { date, status: 'APPROVED' },
    });
    return { conflictingApprovedRequests: requests.filter((r) => !(endTime <= r.startTime || startTime >= r.endTime)) };
  }

  async decidePark(admin: UserContext, id: string, approve: boolean, note?: string) {
    const request = await this.prisma.parkSlotRequest.update({
      where: { id },
      data: { status: approve ? 'APPROVED' : 'DECLINED', reviewedById: admin.id, reviewedAt: new Date(), reviewNote: note },
    });
    await audit(this.prisma, {
      action: approve ? 'park.request.approve' : 'park.request.decline', byId: admin.id, byName: admin.fullName,
      targetType: 'ParkSlotRequest', targetId: id, reason: note,
    });
    return request;
  }

  /** Hourly RSVP reminders before events start (BRD 19.4). */
  async rsvpReminders(): Promise<number> {
    const soon = new Date(Date.now() + 24 * 3_600_000);
    const upcoming = await this.prisma.activity.findMany({
      where: { status: 'SCHEDULED', startsAt: { gte: new Date(), lte: soon }, requiresRsvp: true },
    });
    let sent = 0;
    for (const a of upcoming) {
      const regs = await this.prisma.activityRegistration.findMany({
        where: { activityId: a.id, status: 'GOING' }, select: { userId: true },
      });
      if (regs.length === 0) continue;
      await this.notifications.createMany(regs.map((r) => r.userId), {
        typeKey: 'activity.reminder', title: 'Event reminder',
        body: `“${a.title}” starts soon — see you there!`, link: `/activities/${a.id}`,
        entityType: 'Activity', entityId: a.id,
        dedupeKey: `rsvp-reminder:${a.id}:${a.startsAt.toISOString().slice(0, 13)}`,
      });
      sent += regs.length;
    }
    return sent;
  }
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * 86_400_000);
}