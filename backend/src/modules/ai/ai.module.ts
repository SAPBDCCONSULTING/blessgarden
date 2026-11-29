import { Module } from '@nestjs/common';
import { AiProviderModule } from '../../integrations/ai/ai-provider.module';
import { AiManager } from './ai.manager';
import { EmbeddingsService } from './embeddings.service';
import { AssistantService } from './assistant.service';
import { ComplaintAiService } from './complaint-ai.service';
import { ContentAiService } from './content-ai.service';
import { AiController } from './ai.controller';
import { AiAdminController } from './ai-admin.controller';
import { AiInsightsController } from './ai-insights.controller';

/**
 * AI layer (BRD 14): provider abstraction, embeddings + semantic support,
 * assistant, complaint intelligence, drafting and translation. Depends only
 * on shared infrastructure — every feature module consumes these services.
 */
@Module({
  imports: [AiProviderModule],
  providers: [
    AiManager,
    EmbeddingsService,
    AssistantService,
    ComplaintAiService,
    ContentAiService,
  ],
  controllers: [AiController, AiAdminController, AiInsightsController],
  exports: [AiManager, EmbeddingsService, AssistantService, ComplaintAiService, ContentAiService],
})
export class AiModule {}
