import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { UserContext } from '../../common/user-context';

/** Admin dashboard aggregates (BRD 15.2) — shown per the role of the admin. */
@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  async dashboard(user: UserContext) {
    const canComplaints = user.permissionKeys.has('complaints.viewAll');
    const canModerate = user.isModerator || user.isCommitteeAdmin || user.isSuperAdmin;
    const canUsers = user.permissionKeys.has('users.viewDetails');

    const [residents, households, pendingApprovals, scheduled, parkPending, reports, leases, posts, listings, upcoming] = await Promise.all([
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.household.count(),
      canUsers ? this.prisma.registrationRequest.count({ where: { status: 'PENDING_APPROVAL' } }) : Promise.resolve(0),
      this.prisma.announcement.count({ where: { status: 'SCHEDULED' } }),
      canComplaints ? this.prisma.parkSlotRequest.count({ where: { status: 'PENDING' } }) : Promise.resolve(0),
      canModerate ? this.prisma.contentReport.count({ where: { status: 'PENDING' } }) : Promise.resolve(0),
      this.prisma.household.count({ where: { leaseEndsAt: { lte: new Date(Date.now() + 45 * 86_400_000), gte: new Date() } } }),
      this.prisma.communityPost.count({ where: { status: 'PUBLISHED', createdAt: { gte: new Date(Date.now() - 7 * 86_400_000) } } }),
      this.prisma.marketplaceListing.count({ where: { status: 'ACTIVE' } }),
      this.prisma.activity.findMany({ where: { status: 'SCHEDULED', startsAt: { gte: new Date() } }, orderBy: { startsAt: 'asc' }, take: 5, select: { id: true, title: true, startsAt: true } }),
    ]);

    const issues = canComplaints
      ? await this.prisma.complaint.groupBy({ by: ['status'], _count: { _all: true } })
      : [];
    const issueCounts = canComplaints ? Object.fromEntries(issues.map((i) => [i.status, i._count._all])) : {};
    const overdue = canComplaints
      ? await this.prisma.complaint.count({ where: { isOverdue: true, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'AWAITING_INFORMATION', 'ASSIGNED', 'IN_PROGRESS', 'REOPENED'] } } })
      : 0;

    const superAdmins = await this.prisma.user.count({
      where: { roles: { some: { key: 'super_admin' } }, status: 'ACTIVE' },
    });

    return {
      community: { residents, households, pendingApprovals, newPosts: posts, activeListings: listings, leasesEndingSoon: leases },
      issues: canComplaints ? { byStatus: issueCounts, overdue } : null,
      administration: { pendingReports: reports, scheduledAnnouncements: scheduled, parkRequestsPending: parkPending },
      upcomingActivities: upcoming,
      superAdmin: user.isSuperAdmin ? { count: superAdmins, warning: superAdmins < 2 } : undefined,
    };
  }
}