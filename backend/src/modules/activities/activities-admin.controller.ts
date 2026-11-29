import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { ActivitiesService, ActivityInput } from './activities.service';
import { ActivityDto } from './activities.controller';

export class ParkDecisionDto {
  @IsBoolean() approve: boolean;
  @IsOptional() @IsString() note?: string;
}

@Controller('admin')
export class ActivitiesAdminController {
  constructor(private service: ActivitiesService) {}

  @RequirePermissions('activities.manage')
  @Post('activities')
  create(@CurrentUser() admin: UserContext, @Body() dto: ActivityDto) {
    return this.service.adminCreate(admin, dto as ActivityInput);
  }

  @RequirePermissions('activities.manage')
  @Put('activities/:id')
  update(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ActivityDto) {
    return this.service.adminUpdate(admin, id, dto as ActivityInput);
  }

  @RequirePermissions('activities.manage')
  @Post('activities/:id/cancel')
  cancel(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() body: { reason?: string }) {
    return this.service.cancel(admin, id, body.reason);
  }

  @RequirePermissions('activities.manage')
  @Post('activities/:id/complete')
  complete(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() body: { summary?: string }) {
    return this.service.complete(admin, id, body.summary);
  }

  @RequirePermissions('activities.manage')
  @Get('suggestions')
  suggestions() {
    return this.service.suggestions();
  }

  @RequirePermissions('activities.manage')
  @Post('suggestions/:id/approve')
  approveSuggestion(@CurrentUser() admin: UserContext, @Param('id') id: string) {
    return this.service.approveSuggestion(admin, id);
  }

  @RequirePermissions('activities.manage')
  @Post('suggestions/:id/reject')
  rejectSuggestion(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() body: { note?: string }) {
    return this.service.rejectSuggestion(admin, id, body.note);
  }

  @RequirePermissions('activities.manage')
  @Get('park-requests')
  parkRequests(@Query('status') status?: string) {
    return this.service.parkRequests(status);
  }

  @RequirePermissions('activities.manage')
  @Post('park-requests/:id/decide')
  decidePark(@CurrentUser() admin: UserContext, @Param('id') id: string, @Body() dto: ParkDecisionDto) {
    return this.service.decidePark(admin, id, dto.approve, dto.note);
  }
}