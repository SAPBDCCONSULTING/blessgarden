import { Injectable, Module, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.module';
import { PushService } from '../../integrations/push/push.service';
import { logger } from '../../common/logger';
import { NotificationsService } from './notifications.service';
import { DigestService } from './digest.service';
import { NotificationsController } from './notifications.controller';
import { JobsService, Jobs } from '../jobs/jobs.service';
import { JobsModule } from '../jobs/jobs.module';
import { SettingsModule } from '../settings/settings.module';
import { AiModule } from '../ai/ai.module';

/**
 * Registers notification-related background workers: Web Push delivery
 * (with retry handled by pg-boss) and the weekly digest cron
 * (BRD sections 13.3 and 14.5).
 */
@Injectable()
export class NotificationsJobsRegistrar implements OnModuleInit {
  constructor(
    private jobs: JobsService,
    private prisma: PrismaService,
    private push: PushService,
    private digest: DigestService,
  ) {}

  async onModuleInit() {
    this.jobs.register(Jobs.NOTIFY_PUSH, async (raw) => {
      const data = raw as {
        endpointIds: string[];
        title: string;
        body?: string;
        link?: string;
        typeKey: string;
      };
      const subs = await this.prisma.pushSubscription.findMany({
        where: { id: { in: data.endpointIds }, disabledAt: null },
      });
      for (const sub of subs) {
        const result = await this.push.send(
          { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
          { title: data.title, body: data.body, link: data.link, typeKey: data.typeKey },
        );
        if (result === 'gone') {
          await this.prisma.pushSubscription
            .update({ where: { id: sub.id }, data: { disabledAt: new Date() } })
            .catch(() => undefined);
        }
      }
    });

    this.jobs.register(Jobs.DIGEST_WEEKLY, async () => {
      await this.digest.weekly_job().catch((err) =>
        logger.error('digest.weekly', { err: String(err?.message ?? err) }),
      );
    });
  }
}

@Module({
  imports: [JobsModule, SettingsModule, AiModule],
  providers: [NotificationsService, DigestService, NotificationsJobsRegistrar],
  controllers: [NotificationsController],
  exports: [NotificationsService, DigestService],
})
export class NotificationsModule {}

