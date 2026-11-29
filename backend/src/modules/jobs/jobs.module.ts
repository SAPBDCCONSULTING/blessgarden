import { Module, OnModuleInit, Injectable } from '@nestjs/common';
import { JobsService } from './jobs.service';
import { Jobs } from './jobs.service';
import { CleanupService } from './cleanup.service';
import { FilesModule } from '../files/files.module';

/** Registers the daily maintenance cleanup job (BRD 19.4, 23.4). */
@Injectable()
export class CleanupJobsRegistrar implements OnModuleInit {
  constructor(private jobs: JobsService, private cleanup: CleanupService) {}
  async onModuleInit() {
    this.jobs.register(Jobs.CLEANUP, async () => {
      await this.cleanup.run();
    });
  }
}

/** Job runner infrastructure. Feature modules inject JobsService to
 * register handlers and enqueue work. */
@Module({
  imports: [FilesModule],
  providers: [JobsService, CleanupService, CleanupJobsRegistrar],
  exports: [JobsService],
})
export class JobsModule {}
