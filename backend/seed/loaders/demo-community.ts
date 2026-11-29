import { PrismaClient } from '@prisma/client';
import { readDemo } from '../config';
import { rel } from '../util';

type CommentFixture = { authorSeedKey: string; body: string };
type PostFixture = {
  seedKey: string; authorSeedKey: string; categoryKey?: string; title: string; body: string;
  createdOffset?: string; comments?: CommentFixture[];
  poll?: { seedKey: string; title: string; description?: string; options: string[]; selection?: 'SINGLE' | 'MULTIPLE'; counting?: 'PER_PERSON' | 'PER_HOUSEHOLD'; isAnonymous?: boolean; showResults?: 'SHOW_ALWAYS' | 'AFTER_VOTE' | 'AFTER_CLOSE'; deadlineOffset?: string };
};
type ComplaintFixture = {
  seedKey: string; reporterSeedKey: string; categoryKey?: string; locationKey?: string; title: string; description: string;
  visibility: 'PRIVATE' | 'COMMUNITY'; urgency: 'LOW' | 'MEDIUM' | 'HIGH'; priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  status?: 'SUBMITTED' | 'UNDER_REVIEW' | 'AWAITING_INFORMATION' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' | 'REOPENED';
  createdOffset?: string; updateBody?: string;
};
type ActivityFixture = {
  seedKey: string; authorSeedKey: string; categoryKey?: string; title: string; description: string; startsOffset: string; endsOffset?: string;
  location?: string; organizer?: string; participationInfo?: string; requiresRsvp?: boolean; requiresVolunteers?: boolean;
  status?: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED'; summary?: string; volunteerSlots?: { title: string; description?: string; capacity: number }[];
};
type ListingFixture = {
  seedKey: string; ownerSeedKey: string; categoryKey?: string; type: string; title: string; description: string; price?: number;
  contactSharing: 'EVERYONE' | 'APPROVED_RESPONDERS' | 'HIDDEN'; expiresOffset: string; status?: 'ACTIVE' | 'EXPIRED' | 'COMPLETED';
};
type ContentFixture = {
  posts: PostFixture[]; complaints: ComplaintFixture[]; activities: ActivityFixture[]; listings: ListingFixture[];
  reports: { reporterSeedKey: string; postSeedKey: string; reason: string; note?: string }[];
};

/** Idempotent, stable-key seed fixtures for resident-visible core modules. */
export async function loadCommunityContent(prisma: PrismaClient): Promise<void> {
  const fixtures = readDemo<ContentFixture>('community-content');
  const users = await prisma.user.findMany({ where: { seedKey: { not: null } }, select: { id: true, seedKey: true } });
  const userIds = new Map(users.map((u) => [u.seedKey!, u.id]));
  const requireUser = (key: string) => {
    const id = userIds.get(key);
    if (!id) throw new Error(`Missing demo user seedKey: ${key}`);
    return id;
  };

  const postIds = new Map<string, string>();
  for (const fixture of fixtures.posts) {
    const authorId = requireUser(fixture.authorSeedKey);
    const category = fixture.categoryKey ? await prisma.postCategory.findUnique({ where: { key: fixture.categoryKey } }) : null;
    const existing = await prisma.communityPost.findUnique({ where: { seedKey: fixture.seedKey } });
    const post = existing ?? await prisma.communityPost.create({
      data: {
        seedKey: fixture.seedKey, authorId, categoryId: category?.id, title: fixture.title, body: fixture.body,
        status: 'PUBLISHED', createdAt: rel(fixture.createdOffset) ?? new Date(),
      },
    });
    postIds.set(fixture.seedKey, post.id);

    if (fixture.poll) {
      const existingPoll = await prisma.poll.findUnique({ where: { seedKey: fixture.poll.seedKey } });
      if (!existingPoll) await prisma.poll.create({
        data: {
          seedKey: fixture.poll.seedKey, postId: post.id, createdById: authorId,
          title: fixture.poll.title, description: fixture.poll.description,
          selection: fixture.poll.selection ?? 'SINGLE', counting: fixture.poll.counting ?? 'PER_PERSON',
          isAnonymous: fixture.poll.isAnonymous ?? false, showResults: fixture.poll.showResults ?? 'AFTER_VOTE',
          status: 'OPEN', deadline: rel(fixture.poll.deadlineOffset),
          options: { create: fixture.poll.options.map((text, sortOrder) => ({ text, sortOrder })) },
        },
      });
    }

    for (const comment of fixture.comments ?? []) {
      const commentAuthorId = requireUser(comment.authorSeedKey);
      const exists = await prisma.comment.findFirst({ where: { postId: post.id, authorId: commentAuthorId, body: comment.body } });
      if (!exists) await prisma.comment.create({ data: { postId: post.id, authorId: commentAuthorId, body: comment.body } });
    }
  }

  for (const fixture of fixtures.complaints) {
    const reporterId = requireUser(fixture.reporterSeedKey);
    const category = fixture.categoryKey ? await prisma.complaintCategory.findUnique({ where: { key: fixture.categoryKey } }) : null;
    const location = fixture.locationKey ? await prisma.complaintLocation.findUnique({ where: { key: fixture.locationKey } }) : null;
    const status = fixture.status ?? 'SUBMITTED';
    const createdAt = rel(fixture.createdOffset) ?? new Date();
    const existing = await prisma.complaint.findUnique({ where: { seedKey: fixture.seedKey } });
    const complaint = existing ?? await prisma.complaint.create({
      data: {
        seedKey: fixture.seedKey, reporterId, categoryId: category?.id, locationId: location?.id,
        title: fixture.title, description: fixture.description, visibility: fixture.visibility,
        urgency: fixture.urgency, priority: fixture.priority, status, slaHours: category?.defaultResolutionHours ?? 72,
        createdAt, resolvedAt: ['RESOLVED', 'CLOSED'].includes(status) ? createdAt : null,
        closedAt: status === 'CLOSED' ? createdAt : null,
        updates: { create: [
          { type: 'STATUS_CHANGE', system: true, byId: reporterId, byName: fixture.reporterSeedKey, toStatus: 'SUBMITTED', body: 'Complaint reported.', createdAt },
          ...(status !== 'SUBMITTED' ? [{ type: 'STATUS_CHANGE' as const, system: true, toStatus: status, body: fixture.updateBody ?? `Status updated to ${status.toLowerCase().replaceAll('_', ' ')}.`, createdAt: rel('-1d') ?? new Date() }] : []),
        ] },
      },
    });
    if (status === 'ASSIGNED') {
      const adminId = requireUser('u-president');
      const exists = await prisma.complaintAssignment.findFirst({ where: { complaintId: complaint.id, active: true } });
      if (!exists) await prisma.complaintAssignment.create({ data: { complaintId: complaint.id, assigneeUserId: adminId, assignedById: adminId, active: true, note: 'Assigned for demo workflow.' } });
    }
  }

  for (const fixture of fixtures.activities) {
    const createdById = requireUser(fixture.authorSeedKey);
    const category = fixture.categoryKey ? await prisma.activityCategory.findUnique({ where: { key: fixture.categoryKey } }) : null;
    const startsAt = rel(fixture.startsOffset) ?? new Date(Date.now() + 2 * 86_400_000);
    const endsAt = fixture.endsOffset ? rel(fixture.endsOffset) : null;
    const event = await prisma.activity.upsert({
      where: { seedKey: fixture.seedKey },
      create: {
        seedKey: fixture.seedKey, createdById, categoryId: category?.id, title: fixture.title, description: fixture.description,
        startsAt, endsAt, location: fixture.location, organizer: fixture.organizer, participationInfo: fixture.participationInfo,
        requiresRsvp: fixture.requiresRsvp ?? false, requiresVolunteers: fixture.requiresVolunteers ?? false,
        status: fixture.status ?? 'SCHEDULED', summary: fixture.summary,
        volunteerSlots: fixture.volunteerSlots?.length ? { create: fixture.volunteerSlots } : undefined,
      },
      update: {},
      include: { volunteerSlots: true },
    });
    for (const volunteer of fixture.volunteerSlots ?? []) {
      const slot = event.volunteerSlots.find((s) => s.title === volunteer.title);
      if (!slot) continue;
      const volunteerUserId = requireUser('u-owner');
      const exists = await prisma.activityVolunteer.findUnique({ where: { activityId_userId: { activityId: event.id, userId: volunteerUserId } } });
      if (!exists) await prisma.activityVolunteer.create({ data: { activityId: event.id, userId: volunteerUserId, slotId: slot.id } });
      break;
    }
    if (fixture.requiresRsvp) {
      const rsvpUserId = requireUser('u-tenant');
      const exists = await prisma.activityRegistration.findUnique({ where: { activityId_userId: { activityId: event.id, userId: rsvpUserId } } });
      if (!exists) await prisma.activityRegistration.create({ data: { activityId: event.id, userId: rsvpUserId, status: 'GOING' } });
    }
  }

  for (const fixture of fixtures.listings) {
    const ownerId = requireUser(fixture.ownerSeedKey);
    const category = fixture.categoryKey ? await prisma.listingCategory.findUnique({ where: { key: fixture.categoryKey } }) : null;
    const listing = await prisma.marketplaceListing.upsert({
      where: { seedKey: fixture.seedKey },
      create: {
        seedKey: fixture.seedKey, ownerId, categoryId: category?.id, type: fixture.type as never,
        title: fixture.title, description: fixture.description, price: fixture.price,
        contactSharing: fixture.contactSharing, expiresAt: rel(fixture.expiresOffset) ?? new Date(Date.now() + 30 * 86_400_000),
        status: fixture.status ?? 'ACTIVE',
      },
      update: {},
    });
    if (fixture.seedKey === 'listing-books') {
      const responderId = requireUser('u-tenant');
      const exists = await prisma.listingSave.findUnique({ where: { userId_listingId: { userId: responderId, listingId: listing.id } } });
      if (!exists) await prisma.listingSave.create({ data: { userId: responderId, listingId: listing.id } });
    }
  }

  for (const fixture of fixtures.reports) {
    const reporterId = requireUser(fixture.reporterSeedKey);
    const targetId = postIds.get(fixture.postSeedKey) ?? (await prisma.communityPost.findUnique({ where: { seedKey: fixture.postSeedKey } }))?.id;
    if (!targetId) continue;
    const exists = await prisma.contentReport.findFirst({ where: { reporterId, targetType: 'POST', targetId } });
    if (!exists) await prisma.contentReport.create({ data: { reporterId, targetType: 'POST', targetId, reason: fixture.reason as never, note: fixture.note } });
  }

  console.log(`[seed:demo] community content ready: ${fixtures.posts.length} posts, ${fixtures.complaints.length} complaints, ${fixtures.activities.length} activities, ${fixtures.listings.length} listings`);
}
