import { Module, OnModuleInit, Injectable } from '@nestjs/common';
import { BoardService } from './board.service';
import { BoardController } from './board.controller';
import { BoardAdminController } from './board-admin.controller';
import { NotificationsModule } from '../notifications/notifications.module';
import { JobsModule } from '../jobs/jobs.module';
import { JobsService, Jobs } from '../jobs/jobs.service';

@Injectable()
export class BoardJobsRegistrar implements OnModuleInit {
  constructor(private jobs: JobsService, private service: BoardService) {}
  async onModuleInit() {
    this.jobs.register(Jobs.EXPIRE_LISTINGS, async () => {
      await this.service.expireDue();
    });
  }
}

@Module({
  imports: [NotificationsModule, JobsModule],
  providers: [BoardService, BoardJobsRegistrar],
  controllers: [BoardController, BoardAdminController],
  exports: [BoardService],
})
export class BoardModule {}