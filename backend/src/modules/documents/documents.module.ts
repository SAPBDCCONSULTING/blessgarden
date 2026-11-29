import { Module, OnModuleInit, Injectable } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './documents.controller';
import { JobsModule } from '../jobs/jobs.module';
import { JobsService, Jobs } from '../jobs/jobs.service';
import { AiModule } from '../ai/ai.module';

/** Registers the document text-extraction + embedding job (BRD 12.4, 19.4). */
@Injectable()
export class DocumentsJobsRegistrar implements OnModuleInit {
  constructor(private jobs: JobsService, private service: DocumentsService) {}
  async onModuleInit() {
    this.jobs.register(Jobs.EMBED_DOCUMENT, async (data) => {
      await this.service.embedJob(data.documentId as string);
    });
  }
}

@Module({
  imports: [JobsModule, AiModule],
  providers: [DocumentsService, DocumentsJobsRegistrar],
  controllers: [DocumentsController],
  exports: [DocumentsService],
})
export class DocumentsModule {}