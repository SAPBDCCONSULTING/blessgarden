import { Module, OnModuleInit, Injectable } from '@nestjs/common';
import { ComplaintsService } from './complaints.service';
import { ComplaintsAdminService } from './complaints-admin.service';
import { ComplaintsController } from './complaints.controller';
import { ComplaintsAdminController } from './complaints-admin.controller';
import { AiModule } from '../ai/ai.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { JobsModule } from '../jobs/jobs.module';
import { JobsService, Jobs } from '../jobs/jobs.service';

/** Registers the complaint SLA sweep job (BRD 19.4). */
@Injectable()
export class ComplaintsJobsRegistrar implements OnModuleInit {
  constructor(private jobs: JobsService, private service: ComplaintsAdminService) {}
  async onModuleInit() {
    this.jobs.register(Jobs.COMPLAINT_SLA_SWEEP, async () => {
      await this.service.slaSweep();
    });
  }
}

@Module({
  imports: [AiModule, NotificationsModule, JobsModule],
  providers: [ComplaintsService, ComplaintsAdminService, ComplaintsJobsRegistrar],
  controllers: [ComplaintsController, ComplaintsAdminController],
  exports: [ComplaintsService, ComplaintsAdminService],
})
export class ComplaintsModule {}