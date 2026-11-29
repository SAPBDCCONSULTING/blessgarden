import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { IsIn, IsString } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/access.decorators';
import { ApiError } from '../../common/http-errors';
import { audit } from '../../common/audit-helpers';
import { UserContext } from '../../common/user-context';
import { PrismaService } from '../../database/prisma.module';
import { AI_FEATURES } from './prompts';
import { AiManager } from './ai.manager';
import { ComplaintAiService } from './complaint-ai.service';

export class FeatureToggleDto {
  @IsIn(AI_FEATURES as unknown as string[])
  featureKey: string;

  @IsString()
  enabled: 'true' | 'false';
}

/**
 * AI management (BRD 15.10): activity overview, feature switches (Super
 * Admin), provider status and the complaint priority suggestion aid.
 */
@Controller('admin/ai')
export class AiAdminController {
  constructor(
    private prisma: PrismaService,
    private ai: AiManager,
    private complaintAi: ComplaintAiService,
  ) {}

  @RequireAnyPermission('ai.review', 'ai.manage', 'audit.view')
  @Get('overview')
  async overview() {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const [interactions, usage, flagged, failed] = await Promise.all([
      this.prisma.aIInteraction.findMany({
        where: { createdAt: { gte: monthStart } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.aIUsage.aggregate({
        where: { day: { gte: monthStart } },
        _sum: { requests: true, tokensIn: true, tokensOut: true, costUsd: true },
      }),
      this.prisma.communityPost.count({ where: { isAiFlagged: true, status: 'PUBLISHED' } }),
      this.prisma.aIInteraction.count({ where: { ok: false, createdAt: { gte: monthStart } } }),
    ]);
    return {
      provider: this.ai.providerName,
      features: await this.featureRows(),
      usage: {
        requests: usage._sum.requests ?? 0,
        tokensIn: usage._sum.tokensIn ?? 0,
        tokensOut: usage._sum.tokensOut ?? 0,
        costUsd: usage._sum.costUsd ?? 0,
      },
      recentInteractions: interactions.map((i) => ({
        id: i.id,
        featureKey: i.featureKey,
        ok: i.ok,
        latencyMs: i.latencyMs,
        model: i.model,
        error: i.error,
        createdAt: i.createdAt,
      })),
      moderationFlagsAwaitingReview: flagged,
      failuresThisMonth: failed,
    };
  }

  private async featureRows() {
    const rows = await this.prisma.aIFeatureSetting.findMany();
    const byKey = new Map(rows.map((r) => [r.featureKey, r]));
    return AI_FEATURES.map((key) => ({
      featureKey: key,
      enabled: byKey.get(key)?.enabled ?? true,
      updatedAt: byKey.get(key)?.updatedAt ?? null,
    }));
  }

  @RequirePermissions('ai.manage')
  @Get('features')
  features() {
    return this.featureRows();
  }

  /** Super Admin switches each capability individually (BRD 14.1). */
  @RequirePermissions('ai.manage')
  @Put('features')
  async toggle(@CurrentUser() admin: UserContext, @Body() dto: FeatureToggleDto) {
    const enabled = dto.enabled === 'true';
    const row = await this.prisma.aIFeatureSetting.upsert({
      where: { featureKey: dto.featureKey },
      create: { featureKey: dto.featureKey, enabled, updatedById: admin.id },
      update: { enabled, updatedById: admin.id },
    });
    await audit(this.prisma, {
      action: 'ai.feature.toggle',
      byId: admin.id,
      byName: admin.fullName,
      targetType: 'AIFeatureSetting',
      targetId: dto.featureKey,
      after: { enabled },
    });
    return row;
  }

  /** complaint_priority surfacing for admins; the admin decides (BRD 14.3). */
  @RequireAnyPermission('complaints.viewAll', 'ai.review')
  @Post('complaints/:id/priority-suggestion')
  async prioritySuggestion(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    const complaint = await this.prisma.complaint.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!complaint) throw ApiError.notFound('Complaint');
    const result = await this.complaintAi.suggestPriority(admin.id, {
      title: complaint.title,
      description: complaint.description,
      urgency: complaint.urgency,
      category: complaint.category?.nameEn ?? 'other',
    });
    if (!result?.value) return { fallback: true as const };
    return { ...result.value, aiGenerated: true as const };
  }
}
