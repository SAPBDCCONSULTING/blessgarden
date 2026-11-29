import { Controller, Get, Post, Query } from '@nestjs/common';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { RequireAnyPermission } from '../../common/decorators/access.decorators';
import { PrismaService } from '../../database/prisma.module';
import { EmbeddingsService } from './embeddings.service';

export class InsightsQueryDto {
  @IsOptional() @IsInt() @Min(7) @Max(180)
  days?: number;
}

/**
 * AI-assisted insights (BRD 14.6) for the admin dashboard + the document
 * embedding re-index action (BRD 14.9).
 */
@Controller('admin/ai')
export class AiInsightsController {
  constructor(
    private prisma: PrismaService,
    private embeddings: EmbeddingsService,
  ) {}

  @RequireAnyPermission('ai.review', 'complaints.viewAll')
  @Get('insights')
  async insights(@Query() dto: InsightsQueryDto) {
    const since = new Date(Date.now() - (dto.days ?? 90) * 86_400_000);
    const [byCategory, byLocation, byStatus, recent, suggestions, activities] =
      await Promise.all([
        this.prisma.complaint.groupBy({
          by: ['categoryId'],
          where: { createdAt: { gte: since } },
          _count: { _all: true },
          orderBy: { _count: { categoryId: 'desc' } },
          take: 8,
        }),
        this.prisma.complaint.groupBy({
          by: ['locationId'],
          where: { createdAt: { gte: since } },
          _count: { _all: true },
          orderBy: { _count: { locationId: 'desc' } },
          take: 8,
        }),
        this.prisma.complaint.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.complaint.findMany({
          where: { createdAt: { gte: since } },
          select: { locationId: true },
          take: 300,
        }),
        this.prisma.communityPost.count({
          where: { category: { key: 'community-suggestions' }, createdAt: { gte: since } },
        }),
        this.prisma.activity.findMany({
          where: { status: { in: ['SCHEDULED', 'COMPLETED'] }, startsAt: { gte: since } },
          select: { title: true, startsAt: true, _count: { select: { registrations: true } } },
          orderBy: { startsAt: 'desc' },
          take: 10,
        }),
      ]);

    // Recurring issue detection (same location reported >= 3 times).
    const locCounts = new Map<string, number>();
    for (const r of recent) {
      if (r.locationId) locCounts.set(r.locationId, (locCounts.get(r.locationId) ?? 0) + 1);
    }

    const [categories, locations] = await Promise.all([
      this.prisma.complaintCategory.findMany({ select: { id: true, nameEn: true } }),
      this.prisma.complaintLocation.findMany({ select: { id: true, nameEn: true } }),
    ]);
    const catName = (id: string | null) => categories.find((c) => c.id === id)?.nameEn ?? 'Unknown';
    const locName = (id: string | null) => locations.find((l) => l.id === id)?.nameEn ?? 'Unspecified';

    return {
      periodDays: dto.days ?? 90,
      mostReportedCategories: byCategory.map((g) => ({ name: catName(g.categoryId), count: g._count._all })),
      mostReportedLocations: byLocation.map((g) => ({ name: locName(g.locationId), count: g._count._all })),
      complaintsByStatus: byStatus.map((g) => ({ status: g.status, count: g._count._all })),
      recurringIssues: [...locCounts.entries()]
        .filter(([, count]) => count >= 3)
        .map(([id, count]) => ({ location: locName(id), count })),
      suggestionCount: suggestions,
      recentActivities: activities.map((a) => ({
        title: a.title,
        startsAt: a.startsAt,
        participants: a._count.registrations,
      })),
      vectorSearchAvailable: await this.embeddings.isVectorAvailable(),
      note: 'Aggregates for administrators; resident-facing summaries suppress counts below the configured minimum (BRD 14.6).',
    };
  }

  /** Re-index embeddings after changing the embedding model (BRD 14.9). */
  @RequireAnyPermission('ai.manage', 'documents.manage')
  @Post('reindex')
  reindex() {
    return this.embeddings.reindexAll();
  }
}
