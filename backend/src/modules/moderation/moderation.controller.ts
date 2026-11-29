import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { ModerationService } from './moderation.service';

export class ModerationDto {
  @IsString() @MaxLength(500) reason: string;
}

export class ReviewReportDto {
  @IsIn(['ACTIONED', 'DISMISSED']) action: 'ACTIONED' | 'DISMISSED';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

/** Moderation queue + actions (BRD 6.5, 15.7). */
@Controller('admin')
export class ModerationController {
  constructor(private service: ModerationService) {}

  @RequirePermissions('moderation.act')
  @Get('moderation/queue')
  queue() {
    return this.service.queue();
  }

  @RequirePermissions('moderation.act')
  @Post('moderation/reports/:id/review')
  reviewReport(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ReviewReportDto) {
    return this.service.reviewReport(admin, id, dto.action, dto.note);
  }

  @RequirePermissions('moderation.act')
  @Post('moderation/posts/:id/hide')
  hidePost(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ModerationDto) {
    return this.service.hidePost(admin, id, dto.reason);
  }

  @RequirePermissions('moderation.act')
  @Post('moderation/posts/:id/remove')
  removePost(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ModerationDto) {
    return this.service.removePost(admin, id, dto.reason);
  }

  @RequirePermissions('moderation.act')
  @Post('moderation/posts/:id/restore')
  restorePost(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.service.restorePost(admin, id);
  }

  @RequirePermissions('moderation.act')
  @Post('moderation/posts/:id/lock')
  lockPost(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() body: { lock: boolean }) {
    return this.service.lockPost(admin, id, body.lock);
  }

  @RequirePermissions('moderation.act')
  @Get('moderation/actions')
  actions() {
    return this.service.actionsLog();
  }
}