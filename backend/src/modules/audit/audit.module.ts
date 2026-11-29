import { Controller, Get, Module, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RequireAnyPermission } from '../../common/decorators/access.decorators';
import { PrismaService } from '../../database/prisma.module';

/** Audit log (BRD 16): append-only records viewable by admins. */
@Controller('admin/audit')
export class AuditController {
  constructor(private prisma: PrismaService) {}

  /**
   * Committee admins have read-only access; Super Admins additionally see
   * role/permission and settings changes (audit.admin).
   */
  @RequireAnyPermission('audit.view', 'audit.admin')
  @Get()
  list(
    @Query('action') action?: string,
    @Query('by') by?: string,
    @Query('targetType') targetType?: string,
    @Query('take') take?: string,
  ) {
    const where: Prisma.AuditLogWhereInput = {};
    if (action) where.action = { contains: action };
    if (by) where.byName = { contains: by, mode: 'insensitive' };
    if (targetType) where.targetType = targetType;
    const rows = this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: Math.min(Number(take ?? 100), 500),
    });
    return rows;
  }
}

@Module({ controllers: [AuditController] })
export class AuditModule {}
