import { Module } from '@nestjs/common';
import { PostsService } from './posts.service';
import { CommentsService } from './comments.service';
import { PollsService } from './polls.service';
import { CommunityController } from './community.controller';
import { SettingsModule } from '../settings/settings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiModule } from '../ai/ai.module';
import { JobsModule } from '../jobs/jobs.module';

/** Community + discussion + polls (BRD 6). */
@Module({
  imports: [SettingsModule, NotificationsModule, AiModule, JobsModule],
  providers: [PostsService, CommentsService, PollsService],
  controllers: [CommunityController],
  exports: [PostsService, CommentsService, PollsService],
})
export class CommunityModule {}