import { Module, OnModuleInit, Injectable } from '@nestjs/common';
import { AnnouncementsService } from './announcements.service';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsAdminController } from './announcements-admin.controller';
import { JobsModule } from '../jobs/jobs.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { JobsService, Jobs } from '../jobs/jobs.service';

/** Registers announcement background jobs (schedule-publish + expiry). */
@Injectable()
export class AnnouncementsJobsRegistrar implements OnModuleInit {
  constructor(
    private jobs: JobsService,
    private service: AnnouncementsService,
  ) {}

  async onModuleInit() {
    this.jobs.register(Jobs.PUBLISH_ANNOUNCEMENTS, async () => {
      await this.service.publishDue();
    });
    this.jobs.register(Jobs.EXPIRE_ANNOUNCEMENTS, async () => {
      await this.service.expireDue();
    });
  }
}

@Module({
  imports: [JobsModule, NotificationsModule],
  providers: [AnnouncementsService, AnnouncementsJobsRegistrar],
  controllers: [AnnouncementsController, AnnouncementsAdminController],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}