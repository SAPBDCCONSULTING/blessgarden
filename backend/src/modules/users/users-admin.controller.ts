import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { ApiError } from '../../common/http-errors';
import { assertRecentVerification, audit } from '../../common/audit-helpers';
import { UserContext } from '../../common/user-context';
import { PrismaService } from '../../database/prisma.module';
import { UsersService } from './users.service';

export class DeactivateDto {
  @IsOptional() @IsString() @MaxLength(500)
  reason?: string;
}

export class RestrictDto {
  @IsString() @MinLength(4) @MaxLength(500)
  reason: string;

  @IsOptional() @IsInt() @Min(1) @Max(365)
  days?: number;
}

/** Resident management (BRD 15.3) — committee and super admins. */
@Controller('admin')
export class UsersAdminController {
  constructor(
    private usersSvc: UsersService,
    private prisma: PrismaService,
  ) {}

  @RequirePermissions('users.viewDetails')
  @Get('users')
  adminList(
    @Query('q') q?: string,
    @Query('status') status?: string,
    @Query('householdId') householdId?: string,
    @Query('restricted') restricted?: string,
  ) {
    return this.usersSvc.adminList({ q, status, householdId, restricted: restricted === 'true' });
  }

  @RequirePermissions('users.viewDetails')
  @Get('users/:id')
  adminGet(@Param('id') id: string) {
    return this.usersSvc.adminGet(id);
  }

  /** Sensitive action — requires fresh OTP verification (BRD 4.1). */
  @RequirePermissions('users.manage')
  @Post('users/:id/deactivate')
  deactivate(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: DeactivateDto) {
    assertRecentVerification(admin);
    return this.usersSvc.deactivate(admin, id, dto.reason);
  }

  @RequirePermissions('users.manage')
  @Post('users/:id/reactivate')
  reactivate(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: DeactivateDto) {
    assertRecentVerification(admin);
    return this.usersSvc.reactivate(admin, id, dto.reason);
  }

  @RequirePermissions('moderation.restrictUser')
  @Post('users/:id/restrict')
  restrict(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: RestrictDto) {
    const expiresAt = dto.days ? new Date(Date.now() + dto.days * 86_400_000) : undefined;
    return this.usersSvc.restrictPosting(admin, id, dto.reason, expiresAt);
  }

  @RequirePermissions('moderation.restrictUser')
  @Post('users/:id/unrestrict')
  unrestrict(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.usersSvc.unrestrictAll(admin, id);
  }

  /** Pending DPDP data requests (BRD 23.4). */
  @RequirePermissions('users.manage')
  @Get('data-requests')
  async dataRequests(@Query('status') status?: string) {
    const requests = await this.prisma.dataDeletionRequest.findMany({
      where: { status: (status as never) ?? 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    const userIds = [...new Set(requests.map((r) => r.userId))];
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, fullName: true, phone: true, email: true },
    });
    const byId = new Map(users.map((u) => [u.id, u]));
    return requests.map((r) => ({ ...r, user: byId.get(r.userId) ?? null }));
  }

  @RequirePermissions('users.manage')
  @Post('data-requests/:id/fulfil')
  async fulfil(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    const request = await this.prisma.dataDeletionRequest.findUnique({ where: { id } });
    if (!request) throw ApiError.notFound('Request');
    if (request.status !== 'PENDING') throw ApiError.conflict('This request was already handled.');

    if (request.kind === 'EXPORT') {
      const exportData = await this.prisma.user.findUnique({
        where: { id: request.userId },
        include: {
          profile: true,
          householdMembers: { include: { household: true } },
          posts: true,
          complaints: true,
          listings: true,
          comments: true,
        },
      });
      await this.prisma.dataDeletionRequest.update({
        where: { id },
        data: { status: 'FULFILLED', handledById: admin.id, handledAt: new Date() },
      });
      await audit(this.prisma, {
        action: 'data.export',
        byId: admin.id, byName: admin.fullName,
        targetType: 'DataDeletionRequest', targetId: id,
      });
      return { request, exportData };
    }

    // DELETE: anonymise the account; audit records are retained (BRD 23.4).
    const target = await this.prisma.user.update({
      where: { id: request.userId },
      data: {
        fullName: 'Former resident',
        phone: `removed+${request.userId.slice(-8)}@invalid`,
        email: null,
        status: 'DEACTIVATED',
        profile: {
          update: { intro: null, designation: null, photoFileId: null, showInDirectory: false },
        },
      },
    });
    await this.prisma.session.updateMany({
      where: { userId: target.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.prisma.dataDeletionRequest.update({
      where: { id },
      data: { status: 'FULFILLED', handledById: admin.id, handledAt: new Date() },
    });
    await audit(this.prisma, {
      action: 'data.delete-anonymised',
      byId: admin.id, byName: admin.fullName,
      targetType: 'DataDeletionRequest', targetId: id,
    });
    return { ok: true };
  }
}
