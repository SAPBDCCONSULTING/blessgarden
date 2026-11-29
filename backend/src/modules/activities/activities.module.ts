import { Module, OnModuleInit, Injectable } from '@nestjs/common';
import { ActivitiesService } from './activities.service';
import { ActivitiesController } from './activities.controller';
import { ActivitiesAdminController } from './activities-admin.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { JobsModule } from '../jobs/jobs.module';
import { JobsService, Jobs } from '../jobs/jobs.service';

@Injectable()
export class ActivitiesJobsRegistrar implements OnModuleInit {
  constructor(private jobs: JobsService, private service: ActivitiesService) {}
  async onModuleInit() {
    this.jobs.register(Jobs.RSVP_REMINDERS, async () => {
      await this.service.rsvpReminders();
    });
  }
}

@Module({
  imports: [NotificationsModule, JobsModule],
  providers: [ActivitiesService, ActivitiesJobsRegistrar],
  controllers: [ActivitiesController, ActivitiesAdminController],
  exports: [ActivitiesService],
})
export class ActivitiesModule {}