import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString } from 'class-validator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/access.decorators';
import { UserContext } from '../../common/user-context';
import { NotificationsService } from './notifications.service';
import { DigestService } from './digest.service';

export class MarkReadDto {
  @IsArray() @IsString({ each: true })
  ids: string[];
}

export class UpdatePreferenceDto {
  @IsBoolean() push: boolean;
  @IsBoolean() sms: boolean;
  @IsBoolean() email: boolean;
}

export class PushSubscribeDto {
  @IsString() endpoint: string;

  @IsObject()
  keys: { p256dh: string; auth: string };
}

export class QuietHoursDto {
  @IsOptional() @IsIn(['', 'OFF']) @IsString()
  _unused?: string;

  @IsString() start: string; // "22:00" or empty to disable

  @IsString() end: string;
}

/** Notification centre (BRD 13). Refreshed ~every minute by the frontend. */
@Controller()
export class NotificationsController {
  constructor(
    private notifications: NotificationsService,
    private digest: DigestService,
  ) {}

  @Get('notifications')
  list(
    @CurrentUser() user: UserContext,
    @Query('after') after?: string,
    @Query('take') take?: string,
    @Query('unread') unread?: string,
  ) {
    return this.notifications.list(user.id, {
      after,
      take: take ? Number(take) : undefined,
      unreadOnly: unread === 'true',
    });
  }

  @Get('notifications/unread-count')
  unreadCount(@CurrentUser() user: UserContext) {
    return this.notifications.unreadCount(user.id);
  }

  @Post('notifications/read')
  markRead(@CurrentUser() user: UserContext, @Body() dto: MarkReadDto) {
    return this.notifications.markRead(user.id, dto.ids);
  }

  @Post('notifications/read-all')
  markAllRead(@CurrentUser() user: UserContext) {
    return this.notifications.markAllRead(user.id);
  }

  @Get('notifications/preferences')
  listPreferences(@CurrentUser() user: UserContext) {
    return this.notifications.listPreferences(user.id);
  }

  @Patch('notifications/preferences/:typeKey')
  updatePreference(
    @CurrentUser() user: UserContext,
    @Param('typeKey') typeKey: string,
    @Body() dto: UpdatePreferenceDto,
  ) {
    return this.notifications.updatePreference(user.id, typeKey, dto);
  }

  @Get('notifications/push/vapid')
  vapid() {
    return this.notifications.vapidPublicKey();
  }

  @Post('notifications/push/subscribe')
  subscribe(@CurrentUser() user: UserContext, @Body() dto: PushSubscribeDto) {
    return this.notifications.subscribePush(user.id, { endpoint: dto.endpoint, keys: dto.keys });
  }

  @Post('notifications/push/unsubscribe')
  unsubscribe(@CurrentUser() user: UserContext, @Body() dto: PushSubscribeDto) {
    return this.notifications.unsubscribePush(user.id, dto.endpoint);
  }

  // ---------- weekly community digest (BRD 14.5) ----------

  @Get('digest/latest')
  latestDigest() {
    return this.digest.latestSent();
  }

  @RequirePermissions('ai.review')
  @Get('admin/digest')
  adminList() {
    return this.digest.listRuns();
  }

  @RequirePermissions('ai.review')
  @Post('admin/digest/generate')
  generate() {
    return this.digest.buildWeekDraft();
  }

  @RequirePermissions('ai.review')
  @Post('admin/digest/:id/approve')
  approve(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.digest.approveAndSend(user, id);
  }

  @RequirePermissions('ai.review')
  @Post('admin/digest/:id/discard')
  discard(@CurrentUser() user: UserContext, @Param('id') id: string) {
    return this.digest.discard(user, id);
  }
}
