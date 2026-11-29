import { Controller, Get, Module, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { Public } from '../../common/decorators/access.decorators';

/**
 * Health endpoints (BRD 20.3): a liveness check and a readiness check that
 * verifies the database connection. Mounted outside /api/v1.
 */
@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService) {}

  @Public()
  @Get('live')
  live() {
    return { ok: true };
  }

  @Public()
  @Get('ready')
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { ok: true, database: 'connected' };
    } catch {
      throw new ServiceUnavailableException('Database is not ready.');
    }
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
