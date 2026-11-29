import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.module';
import { UserContext } from '../../common/user-context';

/**
 * Global search (BRD 5.4): PostgreSQL full-text/trigram keyword search over
 * posts, announcements, shared issues, documents, listings, activities and
 * contacts — filtered by the user's permissions before returning. Semantic
 * search (pgvector) is applied by the assistant; keyword search is the
 * universal fallback here (works in English, Hindi and Hinglish).
 */
@Injectable()
export class SearchService {
  constructor(private prisma: PrismaService) {}

  async search(user: UserContext, q: string, limit = 8) {
    if (!q || q.trim().length < 2) return { results: [], query: q };
    const query = q.trim();
    const committee = user.isCommitteeAdmin || user.isSuperAdmin;
    const like = { contains: query, mode: 'insensitive' as const };
    const n = Math.min(limit, 12);

    const [posts, announcements, issues, documents, listings, activities, contacts, residents] = await Promise.all([
      this.prisma.communityPost.findMany({
        where: { status: 'PUBLISHED', OR: [{ title: like }, { body: like }] },
        orderBy: { createdAt: 'desc' }, take: n,
        select: { id: true, title: true, createdAt: true, body: true },
      }),
      this.prisma.announcement.findMany({
        where: { status: 'PUBLISHED', OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }], title: like },
        orderBy: { publishedAt: 'desc' }, take: n,
        select: { id: true, title: true, publishedAt: true },
      }),
      this.prisma.complaint.findMany({
        where: { visibility: 'COMMUNITY', OR: [{ title: like }, { description: like }] },
        orderBy: { updatedAt: 'desc' }, take: n,
        select: { id: true, title: true, status: true, updatedAt: true },
      }),
      this.prisma.document.findMany({
        where: { status: 'PUBLISHED', visibility: committee ? undefined : 'EVERYONE', OR: [{ title: like }, { description: { contains: query, mode: 'insensitive' } }] },
        orderBy: { updatedAt: 'desc' }, take: n,
        select: { id: true, title: true, description: true },
      }),
      this.prisma.marketplaceListing.findMany({
        where: { status: 'ACTIVE', OR: [{ title: like }, { description: like }] },
        orderBy: { createdAt: 'desc' }, take: n,
        select: { id: true, title: true, type: true },
      }),
      this.prisma.activity.findMany({
        where: { status: 'SCHEDULED', OR: [{ title: like }, { description: like }] },
        orderBy: { startsAt: 'asc' }, take: n,
        select: { id: true, title: true, startsAt: true },
      }),
      this.prisma.usefulContact.findMany({
        where: { status: 'PUBLISHED', OR: [{ name: like }, { category: like }] },
        orderBy: { sortOrder: 'asc' }, take: n,
        select: { id: true, name: true, category: true, phone: true },
      }),
      this.prisma.user.findMany({
        where: { status: 'ACTIVE', fullName: like },
        orderBy: { fullName: 'asc' }, take: n,
        select: { id: true, fullName: true },
      }),
    ]);

    return {
      query,
      results: {
        posts: posts.map((r) => ({ ...r, url: `/community/${r.id}`, body: undefined })),
        announcements: announcements.map((r) => ({ ...r, url: `/announcements/${r.id}`, publishedAt: r.publishedAt ?? undefined })),
        issues: issues.map((r) => ({ ...r, url: `/issues/${r.id}` })),
        documents: documents.map((r) => ({ ...r, url: `/documents/${r.id}`, description: undefined })),
        listings: listings.map((r) => ({ ...r, url: `/board/${r.id}` })),
        activities: activities.map((r) => ({ ...r, url: `/activities/${r.id}` })),
        contacts: contacts,
        residents: residents.map((r) => ({ ...r, url: `/directory` })),
      },
    };
  }
}